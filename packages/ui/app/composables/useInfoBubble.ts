type Bubble = { title?: string; text: string; anchor: Element };

// Eine Erklaerblase fuer die ganze Seite, sie steht im Layout
export const useInfoBubble = () => {
  const bubble = useState<Bubble | null>("info-bubble", () => shallowRef(null));
  // Nochmal antippen schliesst sie
  const toggle = (event: Event, text: string, title?: string) => {
    const anchor = event.currentTarget as Element;
    bubble.value =
      bubble.value?.anchor === anchor ? null : { title, text, anchor };
  };
  return {
    bubble,
    toggle,
    close: () => {
      bubble.value = null;
    },
  };
};
