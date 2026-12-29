import {
  AfterViewInit,
  Directive,
  ElementRef,
  HostListener,
  OnDestroy,
  inject,
} from "@angular/core";
@Directive({ selector: '[role="dialog"]', standalone: true })
export class DialogFocus implements AfterViewInit, OnDestroy {
  private element = inject<ElementRef<HTMLElement>>(ElementRef);
  private previous = document.activeElement as HTMLElement | null;
  ngAfterViewInit() {
    queueMicrotask(() => {
      const first =
        this.element.nativeElement.querySelector<HTMLElement>(
          "input:not([readonly]),textarea",
        ) ||
        this.element.nativeElement.querySelector<HTMLElement>(
          "button,a[href],select",
        );
      first?.focus();
    });
  }
  @HostListener("keydown", ["$event"]) trap(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.stopPropagation();
      this.element.nativeElement.parentElement?.click();
      return;
    }
    if (event.key !== "Tab") return;
    const items = Array.from(
      this.element.nativeElement.querySelectorAll<HTMLElement>(
        "button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),a[href]",
      ),
    ).filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0],
      last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
  ngOnDestroy() {
    this.previous?.focus();
  }
}
