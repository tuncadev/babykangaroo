<?php defined('ABSPATH') || exit; ?>
<p style="margin:0 0 10px;color:#17405e;font-size:16px;line-height:24px;font-weight:bold;">Потрібна допомога?</p>
<p style="margin:0 0 14px;font-size:14px;line-height:24px;">Відповідайте на цей лист або зв’яжіться з нами:<br />
  <a href="mailto:<?= esc_html($shop['email']) ?>" style="color:#17405e;text-decoration:underline;"><?= esc_html($shop['email']) ?></a>
</p>
<p style="margin:0 0 14px;font-size:12px;line-height:22px;">
  <a href="<?= esc_url($shop['url']) ?>/contacts" style="color:#17405e;text-decoration:underline;">Контакти</a> &nbsp;·&nbsp;
  <a href="<?= esc_url($shop['url']) ?>/legal#returns-exchanges" style="color:#17405e;text-decoration:underline;">Обмін та повернення</a>
</p>
<p style="margin:0;color:#5b7488;font-size:12px;line-height:19px;">Це сервісний лист щодо вашого замовлення в BabyKangaroo. Зберігайте його, щоб мати деталі покупки під рукою.</p>
