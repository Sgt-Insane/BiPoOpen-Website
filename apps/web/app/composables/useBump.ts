// Handys aneinanderstossen: erkennt einen kurzen, harten Stoss ueber den Beschleunigungssensor.
// Welche zwei Handys zusammengehoeren, entscheidet der Server ueber die Zeit. Fehlalarme sind deshalb harmlos.

// Der Browser misst nur etwa 60-mal pro Sekunde, die Spitze eines Stosses kommt oft gedaempft an.
// Darum zaehlt eine kraeftige Beschleunigung oder ein ploetzlicher Ruck (mit S26 Ultra und S24 ausprobiert)
const THRESHOLD = 8;                    // m/s², ohne Schwerkraft
const JERK_THRESHOLD = 11;              // m/s² Unterschied zwischen zwei Messungen
const COOLDOWN_MS = 1500;
const SENSOR_TEST_MS = 1500;

// Bier im Becher: gedaempfte Feder, angetrieben von der seitlichen Beschleunigung
const SLOSH_OMEGA = 2 * Math.PI * 1.4;
const SLOSH_DAMPING = .22;
const SLOSH_GAIN = 9;

type Vector = [number, number, number];
type MotionEventClass = { requestPermission?: () => Promise<'granted' | 'denied'> };
const getMotionEvent = () => (window as unknown as { DeviceMotionEvent?: MotionEventClass }).DeviceMotionEvent;

// iPhone: Die Erlaubnis gibt es nur beim Antippen. "Mit mehreren Handys" fragt deshalb schon dort, die Seite lauscht dann sofort.
// Eine laufende Anfrage wird geteilt, eine zweite ohne Antippen wuerde abgelehnt
type Permission = 'granted' | 'denied' | 'needsTap';
let isGranted = false;
let request: Promise<Permission> | null = null;
export const requestBumpPermission = (): Promise<Permission> => {
    const MotionEvent = getMotionEvent();
    if (!MotionEvent) return Promise.resolve('denied');
    if (!MotionEvent.requestPermission || isGranted) return Promise.resolve('granted');
    request ??= MotionEvent.requestPermission().then((result) => {
        isGranted = result === 'granted';
        return result;
    }, () => 'needsTap' as const).finally(() => { request = null; });
    return request;
};

// 'waiting': iPhone, wartet auf das Antippen. 'none': kein Sensor oder nicht erlaubt, dann gleichzeitig tippen
export type BumpSensor = 'loading' | 'waiting' | 'active' | 'none';

export const useBump = (onBump: () => void) => {
    const sensor = ref<BumpSensor>('loading');
    const sway = ref(0);                // -1..1, Bier schwappt nach links oder rechts
    const bumpedAt = ref(0);
    const direction = ref<1 | -1>(1);   // Bewegung beim letzten Stoss, 1 = nach rechts

    let gravity: Vector | null = null;
    let previous: Vector | null = null;
    let swayVelocity = 0;
    let velocity = 0;                   // grob, nur fuers Vorzeichen
    let lastTime = 0;
    let isUsed = false;
    let isClosed = false;

    const getAcceleration = ({ acceleration, accelerationIncludingGravity }: DeviceMotionEvent): Vector | null => {
        if (typeof acceleration?.x === 'number') return [acceleration.x, acceleration.y ?? 0, acceleration.z ?? 0];
        if (typeof accelerationIncludingGravity?.x !== 'number') return null;
        // Schwerkraft per Tiefpass herausrechnen
        const raw: Vector = [accelerationIncludingGravity.x, accelerationIncludingGravity.y ?? 0, accelerationIncludingGravity.z ?? 0];
        const base: Vector = gravity ? gravity.map((value, index) => value * .85 + raw[index]! * .15) as Vector : raw;
        gravity = base;
        return raw.map((value, index) => value - base[index]!) as Vector;
    };
    const onMotion = (event: DeviceMotionEvent) => {
        const current = getAcceleration(event);
        if (!current) return;
        isUsed = true;
        sensor.value = 'active';

        const time = performance.now();
        const seconds = lastTime ? Math.min(.05, (time - lastTime) / 1000) : .016;
        lastTime = time;
        const lateral = Math.abs(current[0]) < .3 ? 0 : current[0];
        const velocityBefore = velocity;
        velocity = velocity * .9 + lateral * seconds;
        swayVelocity += (-(SLOSH_OMEGA ** 2) * sway.value - 2 * SLOSH_DAMPING * SLOSH_OMEGA * swayVelocity - SLOSH_GAIN * lateral) * seconds;
        sway.value = Math.max(-1.2, Math.min(1.2, sway.value + swayVelocity * seconds));

        const jerk = previous ? Math.hypot(...current.map((value, index) => value - previous![index]!)) : 0;
        previous = current;
        if (Math.hypot(...current) < THRESHOLD && jerk < JERK_THRESHOLD || Date.now() - bumpedAt.value < COOLDOWN_MS) return;
        // Der Aufprall selbst bremst in die Gegenrichtung
        if (Math.abs(velocityBefore) > .005) direction.value = velocityBefore > 0 ? 1 : -1;
        else if (lateral) direction.value = lateral > 0 ? -1 : 1;
        bumpedAt.value = Date.now();
        navigator.vibrate?.(40);
        onBump();
    };

    const start = async () => {
        const permission = await requestBumpPermission();
        if (permission !== 'granted') {
            sensor.value = permission === 'needsTap' ? 'waiting' : 'none';
            return;
        }
        if (isClosed) return;
        window.addEventListener('devicemotion', onMotion);
        // Computer kennen das Ereignis, liefern aber nie Werte
        setTimeout(() => { if (!isUsed) sensor.value = 'none'; }, SENSOR_TEST_MS);
    };
    // Android braucht kein Antippen, das iPhone lehnt ohne ab
    onMounted(start);
    onBeforeUnmount(() => {
        isClosed = true;
        window.removeEventListener('devicemotion', onMotion);
    });

    return { sensor, sway, bumpedAt, direction, start };
};
