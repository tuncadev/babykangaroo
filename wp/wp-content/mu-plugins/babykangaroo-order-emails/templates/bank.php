<?php defined('ABSPATH') || exit; ?>
<?php if ($bankAccounts) { ?>
<h2 style="margin:24px 0 12px;color:#17405e;font-size:18px;line-height:26px;">Реквізити для переказу</h2>
<?php foreach ($bankAccounts as $account) { ?>
<p style="margin:0 0 18px;font-size:14px;line-height:24px;overflow-wrap:anywhere;">
<?php foreach (['recipient' => 'Отримувач', 'iban' => 'IBAN', 'taxId' => 'РНОКПП / ЄДРПОУ', 'bank' => 'Банк', 'mfo' => 'МФО'] as $key => $label) { if (($account[$key] ?? '') === '') { continue; } ?>
<strong><?= esc_html($label) ?>:</strong> <?= esc_html($account[$key]) ?><br />
<?php } ?>
<strong>Призначення:</strong> Оплата за замовлення №<?= esc_html($data['number']) ?><br />
<strong>Сума:</strong> <?= esc_html($this->money($order->get_total())) ?>
</p>
<?php } } ?>
