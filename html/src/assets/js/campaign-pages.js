import '@fontsource-variable/manrope';
import '@fontsource/poppins/latin-700.css';
import '@fontsource/oswald/cyrillic-400.css';
import '../styles/base/global.css';
import '../styles/components/header.css';
import '../styles/components/dialogs.css';
import '../styles/components/footer.css';
import '../styles/components/campaign.css';
import { initDialogs, initMobileNav, refreshIcons } from './components/ui.js';
import { initCampaignState } from './components/campaign-state.js';
import { CampaignCollection } from './components/campaign-collection.js';
import { initCampaignProduct } from './components/campaign-product.js';
import { initCampaignRoom } from './components/campaign-room.js';
import { CampaignPagination } from './components/campaign-pagination.js';

initDialogs();
initMobileNav();
initCampaignState();
const collection = document.querySelector('[data-cp-collection]');
if (collection) new CampaignCollection(collection).init();
const product = document.querySelector('[data-cp-product-root]');
if (product) initCampaignProduct(product);
if (document.querySelector('[data-cp-room-finish]')) initCampaignRoom();
document.querySelectorAll('[data-cp-shelf]').forEach(shelf => {
  new CampaignPagination(shelf).setItems([...shelf.querySelectorAll('[data-cp-card]')]);
});
refreshIcons();
