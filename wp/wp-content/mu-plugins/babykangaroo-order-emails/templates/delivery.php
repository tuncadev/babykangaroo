<?php defined('ABSPATH') || exit; ?>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#f4f9fc;">
  <tr><td style="padding:20px;border-bottom:1px solid #d5e5ef;">
    <h2 style="margin:0 0 8px;color:#17405e;font-size:15px;line-height:22px;">Доставка</h2>
    <p style="margin:0;font-size:14px;line-height:23px;"><?= esc_html($data['recipient']) ?><br /><?= esc_html($data['delivery']) ?><br /><?= esc_html($data['city']) ?>, <?= esc_html($data['address']) ?></p>
  </td></tr>
  <tr><td style="padding:20px;">
    <h2 style="margin:0 0 8px;color:#17405e;font-size:15px;line-height:22px;">Оплата</h2>
    <p style="margin:0;font-size:14px;line-height:23px;"><?= esc_html($copy['payment']) ?><br /><strong><?= esc_html($copy['paymentStatus']) ?></strong></p>
  </td></tr>
</table>

<?php require __DIR__ . '/bank.php'; ?>
