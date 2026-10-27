<?php defined('ABSPATH') || exit; ?>
<!doctype html>
<html lang="uk" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="x-apple-disable-message-reformatting" />
    <meta name="format-detection" content="telephone=no,date=no,address=no,email=no" />
    <title><?= esc_html($subject) ?></title>
    <!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
    <style>
      a:focus-visible { outline: 2px solid #17405e; outline-offset: 3px; }
      @media only screen and (max-width: 620px) {
        .email-pad { padding-left: 22px !important; padding-right: 22px !important; }
        .email-heading { font-size: 28px !important; line-height: 34px !important; }
        .email-outer { padding: 12px 0 !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;width:100%;background-color:#f4f9fc;color:#17333d;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
    <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;" aria-hidden="true"><?= esc_html($copy['preheader']) ?></div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#f4f9fc;mso-table-lspace:0pt;mso-table-rspace:0pt;">
      <tr><td align="center" class="email-outer" style="padding:32px 12px;">
        <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
        <table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #d5e5ef;mso-table-lspace:0pt;mso-table-rspace:0pt;">
          <tr><td class="email-pad" style="padding:30px 36px;background-color:#eaf5fc;border-bottom:1px solid #d5e5ef;">
            <a href="<?= esc_url($shop['url']) ?>" style="color:#022335;font-size:28px;line-height:34px;font-weight:bold;text-decoration:none;letter-spacing:-1px;">Baby<span style="color:#dc2626;">Kangaroo</span></a>
            <p style="margin:3px 0 0;color:#17405e;font-size:12px;line-height:18px;letter-spacing:0.5px;">магазин дитячих меблів</p>
          </td></tr>
          <tr><td class="email-pad" style="padding:32px 36px 0;">
            <p style="margin:0 0 18px;color:#5b7488;font-size:13px;line-height:20px;">Замовлення №<?= esc_html($data['number']) ?> &nbsp;·&nbsp; <?= esc_html($data['date']) ?></p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 28px;background-color:<?= esc_html($copy['tone'] === 'peach' ? '#fde9e2' : '#eaf5fc') ?>;border-radius:8px;"><tr><td style="padding:24px;">
              <?php require __DIR__ . '/status-illustration.php'; ?>
              <h1 class="email-heading" style="margin:0 0 12px;color:#17405e;font-size:32px;line-height:38px;font-weight:bold;letter-spacing:-0.7px;"><?= esc_html($copy['heading']) ?></h1>
              <p style="margin:0;color:<?= esc_html($copy['tone'] === 'peach' ? '#8a3b2f' : '#17405e') ?>;font-size:15px;line-height:24px;"><?= esc_html($copy['statusNote']) ?></p>
            </td></tr></table>
            <p style="margin:0 0 12px;font-size:16px;line-height:26px;"><?= esc_html($data['greeting'] !== '' ? 'Вітаємо, ' . $data['greeting'] . '!' : 'Вітаємо!') ?></p>
            <p style="margin:0 0 24px;font-size:16px;line-height:26px;"><?= esc_html($copy['intro']) ?></p>
            <?php if ($copy['id'] === 'shipped' || $copy['id'] === 'refunded') { ?>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#eaf5fc;border-left:3px solid #17405e;"><tr><td style="padding:20px;">
                <p style="margin:0 0 7px;color:#17405e;font-size:13px;line-height:20px;"><?= esc_html($copy['id'] === 'shipped' ? 'Номер ТТН Нової пошти' : 'Сума повернення') ?></p>
                <p style="margin:0;color:#17405e;font-size:24px;line-height:32px;font-weight:bold;"><?= esc_html($copy['id'] === 'shipped' ? $data['ttn'] : $this->money($data['refund'])) ?></p>
              </td></tr></table>
            <?php } ?>
          </td></tr>
          <tr><td class="email-pad" style="padding:24px 36px 0;"><?php require __DIR__ . '/summary.php'; ?></td></tr>
          <tr><td class="email-pad" style="padding:24px 36px;"><?php require __DIR__ . '/delivery.php'; ?></td></tr>
          <tr><td class="email-pad" style="padding:0 36px 32px;">
            <h2 style="margin:0 0 8px;color:#17405e;font-size:17px;line-height:24px;"><?= esc_html($copy['nextTitle']) ?></h2>
            <p style="margin:0;font-size:14px;line-height:23px;"><?= esc_html($copy['next']) ?></p>
            <p style="margin:24px 0 0;font-size:15px;line-height:24px;">З турботою про ваш маленький світ,<br /><strong style="color:#17405e;">команда BabyKangaroo</strong></p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0;"><tr><td bgcolor="#17405e" style="border-radius:6px;mso-padding-alt:16px 24px;">
              <a href="<?= esc_url(($copy['action'] ?? '') === 'tracking' ? $data['trackingUrl'] : (($copy['action'] ?? '') === 'payment' ? $data['paymentUrl'] : $data['url'])) ?>" style="display:inline-block;border:1px solid #17405e;border-radius:6px;background-color:#17405e;padding:15px 23px;color:#ffffff;font-size:15px;line-height:22px;font-weight:bold;text-align:center;text-decoration:none;mso-padding-alt:0;"><?= esc_html($copy['button']) ?></a>
            </td></tr></table>
          </td></tr>
          <tr><td class="email-pad" style="padding:26px 36px;background-color:#eaf5fc;border-top:1px solid #d5e5ef;"><?php require __DIR__ . '/footer.php'; ?></td></tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td></tr>
    </table>
  </body>
</html>
