<?php defined('ABSPATH') || exit; ?>

<table role="presentation" aria-hidden="true" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;"><tr>
  <td width="80" height="80" align="center" valign="middle" bgcolor="#ffffff" style="width:80px;height:80px;border:1px solid <?= esc_html($copy['tone'] === 'peach' ? '#e5b8a7' : '#b9d4e5') ?>;border-radius:16px;">
    <?php if (str_starts_with($copy['illustration'], 'parcel')) { ?>
      <table role="presentation" width="44" cellpadding="0" cellspacing="0" border="0" style="width:44px;border:2px solid #17405e;">
        <tr><td align="center" height="12" style="height:12px;border-bottom:2px solid #17405e;"><span style="font-size:10px;line-height:12px;font-family:Courier,monospace;color:#17405e;">|</span></td></tr>
        <tr><td align="center" height="28" style="height:28px;color:#17405e;font-size:22px;line-height:28px;font-weight:bold;"><?= esc_html($copy['illustration'] === 'parcel-check' ? '✓' : ($copy['illustration'] === 'parcel-pack' ? '···' : '→')) ?></td></tr>
      </table>
    <?php } else if (str_starts_with($copy['illustration'], 'card')) { ?>
      <table role="presentation" width="48" cellpadding="0" cellspacing="0" border="0" style="width:48px;border:2px solid <?= esc_html($copy['tone'] === 'peach' ? '#8a3b2f' : '#17405e') ?>;border-radius:4px;">
        <tr><td height="7" style="height:7px;font-size:1px;line-height:7px;">&nbsp;</td></tr>
        <tr><td height="6" bgcolor="<?= esc_html($copy['tone'] === 'peach' ? '#8a3b2f' : '#17405e') ?>" style="height:6px;font-size:1px;line-height:6px;">&nbsp;</td></tr>
        <tr><td align="right" height="22" style="padding:0 6px;height:22px;color:<?= esc_html($copy['tone'] === 'peach' ? '#8a3b2f' : '#17405e') ?>;font-size:20px;line-height:22px;font-weight:bold;"><?= esc_html($copy['illustration'] === 'card-wait' ? '···' : ($copy['illustration'] === 'card-failed' ? '!' : '↶')) ?></td></tr>
      </table>
    <?php } else { ?>
      <table role="presentation" width="46" cellpadding="0" cellspacing="0" border="0" style="width:46px;border:2px solid <?= esc_html($copy['illustration'] === 'cancel' ? '#8a3b2f' : '#17405e') ?>;border-radius:50%;"><tr><td align="center" height="42" style="height:42px;color:<?= esc_html($copy['illustration'] === 'cancel' ? '#8a3b2f' : '#17405e') ?>;font-size:30px;line-height:42px;font-weight:bold;"><?= esc_html($copy['illustration'] === 'cancel' ? '×' : '✓') ?></td></tr></table>
    <?php } ?>
  </td>
</tr></table>
