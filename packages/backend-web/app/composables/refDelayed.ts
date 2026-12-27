// Uebernimmt einen Wert erst, wenn er sich kurz nicht mehr aendert, z.B. beim Tippen
export const refDelayed = <T>(source: Ref<T>, delay: number) => {
    const delayed = ref(source.value) as Ref<T>;
    let timer: ReturnType<typeof setTimeout>;
    watch(source, (value) => {
        clearTimeout(timer);
        timer = setTimeout(() => { delayed.value = value; }, delay);
    });
    onScopeDispose(() => clearTimeout(timer));
    return readonly(delayed) as Readonly<Ref<T>>;
};
