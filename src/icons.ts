import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowLeft02Icon from "@hugeicons/core-free-icons/ArrowLeft02Icon";
import ArrowRight02Icon from "@hugeicons/core-free-icons/ArrowRight02Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import DashboardSquare01Icon from "@hugeicons/core-free-icons/DashboardSquare01Icon";
import Download04Icon from "@hugeicons/core-free-icons/Download04Icon";
import HelpCircleIcon from "@hugeicons/core-free-icons/HelpCircleIcon";
import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";

const icons = {
  "arrow-left": ArrowLeft02Icon,
  "arrow-right": ArrowRight02Icon,
  "arrow-up-right": ArrowUpRight01Icon,
  chevron: ArrowDown01Icon,
  close: Cancel01Icon,
  download: Download04Icon,
  index: DashboardSquare01Icon,
  help: HelpCircleIcon,
  search: Search01Icon,
};

/** Mount the official Hugeicons SVG data without a UI framework. */
export function mountIcons() {
  for (const svg of document.querySelectorAll<SVGSVGElement>("svg[data-icon]")) {
    const icon = icons[svg.dataset.icon as keyof typeof icons];
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.classList.add("icon");
    svg.replaceChildren(
      ...icon.map(([tag, attributes]) => {
        const shape = document.createElementNS("http://www.w3.org/2000/svg", tag);
        for (const [attribute, value] of Object.entries(attributes)) {
          if (attribute === "key") continue;
          shape.setAttribute(attribute.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`), String(value));
        }
        return shape;
      }),
    );
  }
}
