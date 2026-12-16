"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Pop-up menus are <details data-autoclose> elements. Close them when the user taps or clicks outside,
 * presses Escape, picks a link inside, opens another menu, or navigates to another page.
 */
export function AutoCloseMenus() {
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    document.querySelectorAll<HTMLDetailsElement>("details[data-autoclose][open]").forEach((d) => d.removeAttribute("open"));
  }, [pathname, search]);

  useEffect(() => {
    const openMenus = () => Array.from(document.querySelectorAll<HTMLDetailsElement>("details[data-autoclose][open]"));
    const onPointer = (e: Event) => {
      const target = e.target as Node | null;
      for (const d of openMenus()) {
        const inside = !!target && d.contains(target);
        // A tap on a link or button inside the menu (other than its own toggle) also closes it.
        const pickedItem = inside && target instanceof Element && !!target.closest("a, button") && !d.querySelector("summary")?.contains(target);
        if (!inside || pickedItem) d.removeAttribute("open");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      for (const d of openMenus()) {
        d.removeAttribute("open");
        d.querySelector("summary")?.focus();
      }
    };
    const onToggle = (e: Event) => {
      const opened = e.target as HTMLDetailsElement;
      if (!opened.matches?.("details[data-autoclose]") || !opened.open) return;
      for (const d of openMenus()) if (d !== opened && !d.contains(opened)) d.removeAttribute("open");
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    document.addEventListener("toggle", onToggle, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("toggle", onToggle, true);
    };
  }, []);

  return null;
}
