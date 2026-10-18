import {
  createIcons,
  Search,
  ArrowRight,
  ArrowLeft,
  Pause,
  Play,
  ArrowUpRight,
  ArrowUp,
  Heart,
  ShoppingBag,
  Menu,
  LayoutGrid,
  MoveUpRight,
  MoonStar,
  Blocks,
  Armchair,
  HeartHandshake,
  Sparkles,
  Plus,
  CloudMoon,
  X,
  Trash2,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
  List,
  Truck,
  Store,
  CreditCard,
  Wallet,
  Landmark,
  ShieldCheck,
  MapPin,
  CircleCheck,
  CircleAlert,
  PackageCheck,
  Lock,
  User,
  LayoutDashboard,
  Package,
  UserRound,
  UserRoundCog,
  LogOut,
  ClipboardCheck,
  House,
  Eye,
  EyeOff,
  Bell,
  Pencil,
  Copy,
  RotateCcw,
  Mail,
  Phone,
  KeyRound,
  Check,
  MessageCircle,
  Clock,
  Smartphone,
  Building2,
  CircleHelp,
  Paperclip,
  FileText,
  Send,
  ChevronLeft,
} from "lucide";
const icons = {
  Search,
  ArrowRight,
  ArrowLeft,
  Pause,
  Play,
  ArrowUpRight,
  ArrowUp,
  Heart,
  ShoppingBag,
  Menu,
  LayoutGrid,
  MoveUpRight,
  MoonStar,
  Blocks,
  Armchair,
  HeartHandshake,
  Sparkles,
  Plus,
  CloudMoon,
  X,
  Trash2,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
  List,
  Truck,
  Store,
  CreditCard,
  Wallet,
  Landmark,
  ShieldCheck,
  MapPin,
  CircleCheck,
  CircleAlert,
  PackageCheck,
  Lock,
  User,
  LayoutDashboard,
  Package,
  UserRound,
  UserRoundCog,
  LogOut,
  ClipboardCheck,
  House,
  Eye,
  EyeOff,
  Bell,
  Pencil,
  Copy,
  RotateCcw,
  Mail,
  Phone,
  KeyRound,
  Check,
  MessageCircle,
  Clock,
  Smartphone,
  Building2,
  CircleHelp,
  Paperclip,
  FileText,
  Send,
  ChevronLeft,
};
export const refreshIcons = () => createIcons({ icons });
export const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
let toastTimer;
export function toast(message) {
  const element = document.querySelector("[data-toast]");
  element.textContent = message;
  element.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("visible"), 2600);
}
export function openDialog(dialog) {
  document.querySelectorAll("dialog[open]").forEach((open) => open.close());
  dialog.showModal();
}
export function initMobileNav() {
  const menu = document.querySelector("[data-menu-toggle]");
  const navigation = document.querySelector("#main-nav");
  function closeMenu() {
    navigation.classList.remove("open");
    menu.setAttribute("aria-expanded", "false");
    menu.setAttribute("aria-label", "Відкрити меню");
  }
  menu.addEventListener("click", () => {
    const open = menu.getAttribute("aria-expanded") !== "true";
    menu.setAttribute("aria-expanded", open);
    menu.setAttribute("aria-label", open ? "Закрити меню" : "Відкрити меню");
    navigation.classList.toggle("open", open);
  });
  navigation.addEventListener("click", (event) => {
    if (event.target.closest("a")) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      menu.getAttribute("aria-expanded") === "true"
    ) {
      closeMenu();
      menu.focus();
    }
  });
}
export function initDialogs() {
  document.addEventListener("click", (event) => {
    const closer = event.target.closest("[data-close-dialog]");
    if (closer) closer.closest("dialog").close();
  });
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
        dialog.close();
    });
  });
}
