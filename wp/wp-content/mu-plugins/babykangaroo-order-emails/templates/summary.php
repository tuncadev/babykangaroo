<?php defined('ABSPATH') || exit; ?>
<h2 style="margin:0 0 16px;color:#17405e;font-size:18px;line-height:26px;">Ваше замовлення</h2>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;font-size:14px;line-height:22px;">
  <caption style="text-align:left;font-size:12px;line-height:18px;color:#5b7488;padding-bottom:8px;">Склад і початкова сума замовлення №<?= esc_html($data['number']) ?></caption>
  <thead><tr>
    <th scope="col" align="left" style="padding:10px 0;border-top:1px solid #d5e5ef;border-bottom:1px solid #d5e5ef;color:#5b7488;font-size:12px;">Товар</th>
    <th scope="col" align="right" style="padding:10px 0 10px 12px;border-top:1px solid #d5e5ef;border-bottom:1px solid #d5e5ef;color:#5b7488;font-size:12px;">Сума</th>
  </tr></thead>
  <tbody>
    <?php foreach ($data['items'] as $item) { ?>
    <tr>
      <td valign="top" style="padding:16px 12px 16px 0;border-bottom:1px solid #d5e5ef;">
        <strong style="color:#17405e;font-size:15px;"><?= esc_html($item['name']) ?></strong><br />
        <span style="color:#5b7488;font-size:12px;line-height:20px;"><?= esc_html($item['options']) ?><br />Кількість: <?= esc_html($item['quantity']) ?></span>
      </td>
      <td align="right" valign="top" style="padding:16px 0;border-bottom:1px solid #d5e5ef;white-space:nowrap;font-weight:bold;"><?= wp_kses_post($item['formattedTotal']) ?></td>
    </tr>
    <?php } ?>
  </tbody>
  <tfoot>
    <?php foreach ($totals as $key => $total) {
      $label = match ($key) {
        'cart_subtotal' => 'Товари', 'discount' => 'Знижка', 'shipping' => 'Доставка',
        'payment_method' => 'Спосіб оплати', 'order_total' => 'Разом',
        'refund' => 'Повернення', default => $total['label'],
      };
      $isTotal = $key === 'order_total'; ?>
    <tr><th scope="row" align="left" style="padding:12px 8px 12px 0;border-bottom:1px solid #d5e5ef;color:#17405e;font-weight:<?= $isTotal ? 'bold' : 'normal' ?>;"><?= esc_html(rtrim(wp_strip_all_tags($label), ':')) ?></th><td align="right" style="padding:12px 0;border-bottom:1px solid #d5e5ef;color:#17405e;font-size:<?= $isTotal ? '20' : '14' ?>px;"><?= wp_kses_post($total['value']) ?></td></tr>
    <?php } ?>
  </tfoot>
</table>
<?php if ($order->get_customer_note() !== '') { ?>
<p style="margin:18px 0 0;font-size:14px;line-height:23px;"><strong>Примітка до замовлення:</strong><br /><?= nl2br(esc_html($order->get_customer_note())) ?></p>
<?php } ?>
