<?php
declare(strict_types=1);
namespace BabyKangaroo\Accounts;

defined('ABSPATH') || exit;

/**
 * Storefront-only account endpoints (signed, see RequestSignature). All POST with a JSON body:
 *   account/login            {login (email or username), password, remember, ip} → {session, expires, customer}
 *   account/register         {firstName, lastName, email, phone, password, ip} → {session, expires, customer}
 *   account/logout           {session}
 *   account/me               {session}                                 → {customer}
 *   account/password/forgot  {email, ip}                               always {sent: true} (no account probing)
 *   account/password/check   {login, key}                              → {valid}
 *   account/password/reset   {login, key, password}                    → {session, expires, customer}
 *   account/orders           {session, limit}                          → {orders, total, inTransit}
 *   account/orders/claim     {session, order, key}                     attaches an order just placed as a guest
 *   account/orders/detail    {session, number}                         → {order} with totals
 *   account/orders/pay       {session, number}                         → {reference: "<id>.<key>"} for the payment flow
 *   account/orders/reorder   {session, number}                         → {lines} to add to the cart again
 *   account/wishlist         {session}                                 → {ids}
 *   account/wishlist/save    {session, ids, merge}                     → {ids}; merge adds the browser's list on sign-in
 *   account/wishlist/cart    {session}                                 → {lines} for «Усе до кошика»
 *   account/addresses        {session}                                 → {addresses} (default first)
 *   account/addresses/save   {session, address}                        → {addresses}; without id it adds one
 *   account/addresses/delete {session, id}                             → {addresses}
 *   account/addresses/default {session, id}                            → {addresses}
 *   account/profile          {session, firstName, lastName, phone, email, password} → {customer}; password only for a new email
 *   account/password/change  {session, current, next}                  → {session, expires, customer}; other devices are signed out
 *   account/notifications    {session, news}                           → {customer}
 *   account/logout/all       {session}                                 signs out every device
 *   account/delete           {session, password}                       deletes the account; orders stay
 * The visitor IP is used only for rate limits and never stored.
 */
final class RestController
{
    private const NAMESPACE = 'babykangaroo/v1';
    private const MIN_PASSWORD = 8;

    public function __construct(
        private readonly RequestSignature $signature,
        private readonly RateLimiter $limits,
        private readonly Sessions $sessions,
        private readonly Customers $customers,
        private readonly PasswordReset $reset,
        private readonly Orders $orders,
        private readonly Wishlist $wishlist,
        private readonly Addresses $addresses,
    ) {
    }

    public function register(): void
    {
        add_action('rest_api_init', function (): void {
            $routes = [
                'login' => 'login', 'register' => 'registerCustomer', 'logout' => 'logout', 'me' => 'me',
                'password/forgot' => 'forgot', 'password/check' => 'checkReset', 'password/reset' => 'completeReset',
                'orders' => 'orders', 'orders/claim' => 'claimOrder', 'orders/detail' => 'orderDetail',
                'orders/pay' => 'payOrder', 'orders/reorder' => 'reorder',
                'wishlist' => 'wishlist', 'wishlist/save' => 'saveWishlist', 'wishlist/cart' => 'wishlistCart',
                'profile' => 'profile', 'password/change' => 'changePassword', 'notifications' => 'notifications',
                'logout/all' => 'logoutAll', 'delete' => 'deleteAccount',
                'addresses' => 'addresses', 'addresses/save' => 'saveAddress', 'addresses/delete' => 'deleteAddress', 'addresses/default' => 'defaultAddress',
            ];
            foreach ($routes as $route => $method) {
                register_rest_route(self::NAMESPACE, '/account/' . $route, [
                    'methods' => 'POST', 'callback' => [$this, $method], 'permission_callback' => [$this->signature, 'valid'],
                ]);
            }
        });
    }

    /** Signs in with the email or the WordPress username. */
    public function login(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $login = strtolower($this->text($request, 'login'));
        $ip = $this->text($request, 'ip');
        if ($this->limits->blocked('login_account', $login) || $this->limits->blocked('login_ip', $ip)) {
            return $this->error('too_many', 'Забагато спроб входу. Спробуйте за 15 хвилин або відновіть пароль.', 429);
        }
        $password = (string) $request->get_param('password');
        $user = match (true) {
            $login === '' => null,
            is_email($login) !== false => wp_authenticate_email_password(null, sanitize_email($login), $password),
            default => wp_authenticate_username_password(null, sanitize_user($login), $password),
        };
        // Told only after the right password, so it reveals nothing about which accounts exist.
        if ($user instanceof \WP_User && !Customers::allowed($user)) {
            return $this->error('staff_account', 'Це службовий обліковий запис магазину. Він працює лише в адмінпанелі WordPress; для покупок створіть окремий кабінет покупця.', 403);
        }
        if (!$user instanceof \WP_User) {
            $this->limits->hit('login_account', $login);
            $this->limits->hit('login_ip', $ip);
            return $this->error('invalid_login', 'Невірний логін, email або пароль.', 401);
        }
        $this->limits->clear('login_account', $login);
        return $this->signedIn($user, (bool) $request->get_param('remember'));
    }

    public function registerCustomer(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $ip = $this->text($request, 'ip');
        if ($this->limits->blocked('register_ip', $ip)) {
            return $this->error('too_many', 'Забагато реєстрацій з цього пристрою. Спробуйте пізніше.', 429);
        }
        $input = [
            'firstName' => $this->text($request, 'firstName'), 'lastName' => $this->text($request, 'lastName'),
            'email' => $this->email($request), 'phone' => $this->text($request, 'phone'),
            'password' => (string) $request->get_param('password'),
        ];
        if ($input['firstName'] === '' || $input['lastName'] === '' || !is_email($input['email'])) {
            return $this->error('invalid_fields', 'Перевірте ім’я, прізвище та email.', 400);
        }
        if (mb_strlen($input['password']) < self::MIN_PASSWORD) {
            return $this->error('weak_password', 'Пароль має містити щонайменше 8 символів.', 400);
        }
        if (email_exists($input['email'])) {
            return $this->error('email_exists', 'Кабінет з цим email уже є. Увійдіть або відновіть пароль.', 409);
        }
        $this->limits->hit('register_ip', $ip);
        $user = $this->customers->create($input);
        if (is_wp_error($user)) {
            return $this->error('register_failed', 'Не вдалося створити кабінет. Спробуйте ще раз.', 500);
        }
        return $this->signedIn($user, true);
    }

    public function logout(\WP_REST_Request $request): \WP_REST_Response
    {
        $this->sessions->destroy($this->text($request, 'session'));
        return $this->respond(['ok' => true]);
    }

    public function me(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->sessions->user($this->text($request, 'session'));
        return $user ? $this->respond(['customer' => $this->customers->view($user)]) : $this->error('signed_out', 'Увійдіть до кабінету.', 401);
    }

    public function forgot(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $email = $this->email($request);
        $ip = $this->text($request, 'ip');
        if ($this->limits->blocked('reset_email', $email) || $this->limits->blocked('reset_ip', $ip)) {
            return $this->error('too_many', 'Забагато запитів. Спробуйте за годину.', 429);
        }
        $this->limits->hit('reset_email', $email);
        $this->limits->hit('reset_ip', $ip);
        $user = is_email($email) ? get_user_by('email', $email) : false;
        if ($user instanceof \WP_User && Customers::allowed($user)) {
            $this->reset->send($user);
        }
        return $this->respond(['sent' => true]);
    }

    public function checkReset(\WP_REST_Request $request): \WP_REST_Response
    {
        $user = $this->reset->check($this->text($request, 'login'), $this->text($request, 'key'));
        return $this->respond(['valid' => $user instanceof \WP_User]);
    }

    public function completeReset(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->reset->check($this->text($request, 'login'), $this->text($request, 'key'));
        if (is_wp_error($user)) {
            return $user;
        }
        $password = (string) $request->get_param('password');
        if (mb_strlen($password) < self::MIN_PASSWORD) {
            return $this->error('weak_password', 'Пароль має містити щонайменше 8 символів.', 400);
        }
        $this->reset->complete($user, $password);
        return $this->signedIn($user, false);
    }

    public function orders(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->sessions->user($this->text($request, 'session'));
        if (!$user) {
            return $this->error('signed_out', 'Увійдіть до кабінету.', 401);
        }
        $limit = max(1, min(100, (int) $request->get_param('limit') ?: 10));
        return $this->respond($this->orders->recent($user, $limit) + ['inTransit' => $this->orders->inTransitCount($user)]);
    }

    public function claimOrder(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->sessions->user($this->text($request, 'session'));
        if (!$user) {
            return $this->error('signed_out', 'Увійдіть до кабінету.', 401);
        }
        return $this->respond(['claimed' => $this->orders->claim($user, (int) $request->get_param('order'), $this->text($request, 'key'))]);
    }

    public function orderDetail(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $order = $this->ownOrder($request);
        return $order instanceof \WC_Order ? $this->respond(['order' => $this->orders->detail($order)]) : $order;
    }

    public function payOrder(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $order = $this->ownOrder($request);
        if (!$order instanceof \WC_Order) {
            return $order;
        }
        if (!$this->orders->payable($order)) {
            return $this->error('not_payable', 'Це замовлення не можна оплатити онлайн.', 409);
        }
        return $this->respond(['reference' => $this->orders->paymentReference($order)]);
    }

    public function reorder(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $order = $this->ownOrder($request);
        return $order instanceof \WC_Order ? $this->respond(['lines' => $this->orders->reorderLines($order)]) : $order;
    }

    public function wishlist(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        return $user instanceof \WP_User ? $this->respond(['ids' => $this->wishlist->ids($user)]) : $user;
    }

    public function saveWishlist(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        if (!$user instanceof \WP_User) {
            return $user;
        }
        $ids = $request->get_param('ids');
        return $this->respond(['ids' => $this->wishlist->save($user, is_array($ids) ? array_slice($ids, 0, 500) : [], (bool) $request->get_param('merge'))]);
    }

    public function wishlistCart(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        return $user instanceof \WP_User ? $this->respond(['lines' => $this->wishlist->cartLines($user)]) : $user;
    }

    public function profile(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        if (!$user instanceof \WP_User) {
            return $user;
        }
        $input = [
            'firstName' => $this->text($request, 'firstName'), 'lastName' => $this->text($request, 'lastName'),
            'phone' => $this->text($request, 'phone'), 'email' => $this->email($request), 'password' => (string) $request->get_param('password'),
        ];
        if ($input['firstName'] === '' || $input['lastName'] === '' || $input['phone'] === '' || $input['email'] === '') {
            return $this->error('invalid_fields', 'Заповніть ім’я, прізвище, телефон та email.', 400);
        }
        $updated = $this->customers->update($user, $input);
        return $updated instanceof \WP_User ? $this->respond(['customer' => $this->customers->view($updated)]) : $updated;
    }

    public function changePassword(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        if (!$user instanceof \WP_User) {
            return $user;
        }
        if (!wp_check_password((string) $request->get_param('current'), $user->user_pass, $user->ID)) {
            return $this->error('wrong_password', 'Поточний пароль не підходить.', 403);
        }
        $next = (string) $request->get_param('next');
        if (mb_strlen($next) < self::MIN_PASSWORD) {
            return $this->error('weak_password', 'Пароль має містити щонайменше 8 символів.', 400);
        }
        wp_set_password($next, $user->ID);
        $this->sessions->destroyAll($user);
        return $this->signedIn(get_user_by('id', $user->ID), true);
    }

    public function notifications(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        if (!$user instanceof \WP_User) {
            return $user;
        }
        $this->customers->setNews($user, (bool) $request->get_param('news'));
        return $this->respond(['customer' => $this->customers->view($user)]);
    }

    public function logoutAll(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        if (!$user instanceof \WP_User) {
            return $user;
        }
        $this->sessions->destroyAll($user);
        return $this->respond(['ok' => true]);
    }

    public function deleteAccount(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        if (!$user instanceof \WP_User) {
            return $user;
        }
        $result = $this->customers->delete($user, (string) $request->get_param('password'));
        return is_wp_error($result) ? $result : $this->respond(['deleted' => true]);
    }

    public function addresses(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        return $user instanceof \WP_User ? $this->respond(['addresses' => $this->addresses->all($user)]) : $user;
    }

    public function saveAddress(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        $address = $request->get_param('address');
        return $user instanceof \WP_User ? $this->addressResult($this->addresses->save($user, is_array($address) ? $address : [])) : $user;
    }

    public function deleteAddress(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        return $user instanceof \WP_User ? $this->addressResult($this->addresses->delete($user, $this->text($request, 'id'))) : $user;
    }

    public function defaultAddress(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        $user = $this->customer($request);
        return $user instanceof \WP_User ? $this->addressResult($this->addresses->makeDefault($user, $this->text($request, 'id'))) : $user;
    }

    /** @param list<array<string, mixed>>|\WP_Error $result */
    private function addressResult(array|\WP_Error $result): \WP_REST_Response|\WP_Error
    {
        return is_wp_error($result) ? $result : $this->respond(['addresses' => $result]);
    }

    private function customer(\WP_REST_Request $request): \WP_User|\WP_Error
    {
        return $this->sessions->user($this->text($request, 'session')) ?? $this->error('signed_out', 'Увійдіть до кабінету.', 401);
    }

    /** The signed-in customer's order named by «number», or the error to return. */
    private function ownOrder(\WP_REST_Request $request): \WC_Order|\WP_Error
    {
        $user = $this->sessions->user($this->text($request, 'session'));
        if (!$user) {
            return $this->error('signed_out', 'Увійдіть до кабінету.', 401);
        }
        return $this->orders->find($user, $this->text($request, 'number')) ?? $this->error('not_found', 'Замовлення не знайдено.', 404);
    }

    private function signedIn(\WP_User $user, bool $remember): \WP_REST_Response
    {
        return $this->respond($this->sessions->create($user, $remember) + ['customer' => $this->customers->view($user)]);
    }

    private function email(\WP_REST_Request $request): string
    {
        return strtolower(sanitize_email($this->text($request, 'email')));
    }

    private function text(\WP_REST_Request $request, string $key): string
    {
        $value = $request->get_param($key);
        return is_string($value) ? trim(sanitize_text_field($value)) : '';
    }

    private function error(string $code, string $message, int $status): \WP_Error
    {
        return new \WP_Error($code, $message, ['status' => $status]);
    }

    /** @param array<string, mixed> $data */
    private function respond(array $data): \WP_REST_Response
    {
        $response = new \WP_REST_Response($data);
        $response->header('Cache-Control', 'private, no-store');
        return $response;
    }
}
