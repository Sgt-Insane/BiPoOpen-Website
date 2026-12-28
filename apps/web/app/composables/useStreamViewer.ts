// Zuschauer: verbindet sich direkt mit dem Kamera-Handy.
const CONNECT_MS = 25000;
const LOST_MS = 10000;

export type ViewerState = 'idle' | 'connecting' | 'playing' | 'failed' | 'full' | 'ended';

// H.264 zuerst: das kodieren Handys in Hardware, das schont Akku und Waerme am Kamera-Handy
const preferH264 = (transceiver: RTCRtpTransceiver) => {
    const codecs = RTCRtpReceiver.getCapabilities?.('video')?.codecs;
    if (!codecs || !transceiver.setCodecPreferences) return;
    const isH264 = (codec: { mimeType: string }) => codec.mimeType.toLowerCase() === 'video/h264';
    try { transceiver.setCodecPreferences([...codecs.filter(isH264), ...codecs.filter(codec => !isH264(codec))]); } catch { /* egal: dann waehlt der Browser */ }
};

export const useStreamViewer = () => {
    const api = useApi();
    const state = ref<ViewerState>('idle');
    const stream = shallowRef<MediaStream | null>(null);
    let connection: RTCPeerConnection | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let run = 0;

    const close = (next: ViewerState) => {
        run++;
        if (timer) clearTimeout(timer);
        timer = null;
        connection?.close();
        connection = null;
        stream.value = null;
        state.value = next;
    };

    const failAfter = (ms: number) => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => close('failed'), ms);
    };

    const start = async (gameId: string) => {
        close('connecting');
        const current = run;
        if (typeof RTCPeerConnection === 'undefined') { state.value = 'failed'; return; }
        failAfter(CONNECT_MS);
        try {
            const opened = new RTCPeerConnection(RTC_CONFIG);
            connection = opened;
            const received = new MediaStream();
            opened.ontrack = ({ track }) => { received.addTrack(track); };
            opened.onconnectionstatechange = () => {
                if (current !== run) return;
                if (opened.connectionState === 'connected') {
                    if (timer) clearTimeout(timer);
                    timer = null;
                    stream.value = received;
                    state.value = 'playing';
                } else if (opened.connectionState === 'disconnected') failAfter(LOST_MS);
                else if (opened.connectionState === 'failed' || opened.connectionState === 'closed') close('failed');
            };
            preferH264(opened.addTransceiver('video', { direction: 'recvonly' }));
            opened.addTransceiver('audio', { direction: 'recvonly' });
            await opened.setLocalDescription(await opened.createOffer());
            const viewers = api.live({ id: gameId }).stream.viewers;
            const { viewerId } = await unwrap(viewers.post({ offer: await getCompleteDescription(opened) }));
            let answer: string | null = null;
            while (!answer && current === run) ({ answer } = await unwrap(viewers({ viewerId }).get()));
            if (current !== run) return;
            await opened.setRemoteDescription({ type: 'answer', sdp: answer! });
        } catch (error) {
            if (current !== run) return;
            const status = error instanceof ApiRequestError ? error.status : 0;
            close(status === 409 ? 'full' : status === 404 ? 'ended' : 'failed');
        }
    };

    onBeforeUnmount(() => close('idle'));

    return { state, stream, start, close };
};
