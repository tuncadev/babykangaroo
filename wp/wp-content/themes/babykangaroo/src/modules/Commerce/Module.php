<?php
declare(strict_types=1);
namespace BabyKangaroo\Modules\Commerce;

use BabyKangaroo\Classes\Contracts\ModuleInterface;

final class Module implements ModuleInterface
{
    public function register(): void
    {
        add_action('rest_api_init', [$this, 'routes']);
    }

    public function routes(): void
    {
        register_rest_route('babykangaroo/v1', '/products/(?P<id>\d+)/options', [
            'methods'=>'GET', 'permission_callback'=>'__return_true', 'callback'=>[$this, 'options'],
            'args'=>['id'=>['required'=>true, 'type'=>'integer', 'sanitize_callback'=>'absint']],
        ]);
    }

    public function options(\WP_REST_Request $request): \WP_REST_Response|\WP_Error
    {
        if (!function_exists('wc_get_product')) { return new \WP_Error('unavailable', 'Каталог тимчасово недоступний.', ['status'=>503]); }
        $product = wc_get_product((int)$request['id']);
        if (!$product || $product->get_status() !== 'publish' || !in_array($product->get_type(), ['simple','variable'], true) || $product->get_catalog_visibility() === 'hidden') {
            return new \WP_Error('not_found', 'Товар недоступний для замовлення.', ['status'=>404]);
        }
        $attributes=[]; $variations=[];
        if ($product->is_type('variable')) {
            // Use the stored attribute key: sanitize_title() of the name changed with the transliteration plugin (2026-10-16),
            // so recomputing it no longer matches the keys saved on older variations.
            foreach ($product->get_attributes() as $key => $attribute) {
                if (!$attribute->get_variation()) { continue; }
                $options=[];
                if ($attribute->is_taxonomy()) {
                    foreach ($attribute->get_terms() as $term) { $options[]=['value'=>$term->slug,'label'=>$term->name]; }
                } else {
                    foreach ($attribute->get_options() as $value) { $options[]=['value'=>(string)$value,'label'=>(string)$value]; }
                }
                $attributes[]=['key'=>(string)$key,'name'=>$attribute->get_name(),'label'=>wc_attribute_label($attribute->get_name()),'options'=>$options];
            }
            foreach ($product->get_children() as $id) {
                $variation=wc_get_product($id);
                if (!$variation || $variation->get_status() !== 'publish') { continue; }
                $variations[]=$this->choice($variation);
            }
        } else { $variations[]=$this->choice($product); }
        $response = new \WP_REST_Response(['id'=>$product->get_id(),'attributes'=>$attributes,'variations'=>$variations,'currency'=>get_woocommerce_currency()], 200);
        $response->header('Cache-Control','no-store');
        return $response;
    }

    private function choice(\WC_Product $product): array
    {
        $price=$product->get_price();
        // Add-ons (pillow, LED, mattress…) are attached by the babykangaroo-addons mu-plugin.
        return apply_filters('babykangaroo_product_choice', [
            'id'=>$product->get_id(),
            'attributes'=>$product->is_type('variation') ? $product->get_attributes() : (object)[],
            'price'=>$price === '' ? null : (float)wc_get_price_to_display($product),
            'purchasable'=>$product->is_purchasable() && $product->is_in_stock() && $price !== '',
            'minQuantity'=>$product->get_min_purchase_quantity(),
            'maxQuantity'=>$product->get_max_purchase_quantity(),
            'image'=>wp_get_attachment_image_url($product->get_image_id(), 'large') ?: '',
        ], $product);
    }
}
