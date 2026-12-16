"use client";
import { useEffect, useRef, useState } from "react";
import { speechChunks } from "@/lib/speech";

const LANG: Record<string, string> = { en: "en", sn: "sn", nd: "nd" };

/** Native text-to-speech exposed by the Android/iOS app shell (@capacitor-community/text-to-speech). */
type NativeTts = {
  speak(o: { text: string; lang?: string; rate?: number; category?: string }): Promise<void>;
  stop(): Promise<void>;
};
function nativeTts(): NativeTts | null {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { TextToSpeech?: NativeTts } } }).Capacitor;
  return cap?.isNativePlatform?.() && cap.Plugins?.TextToSpeech ? cap.Plugins.TextToSpeech : null;
}

/** Text-to-speech with the device's own voices – free, works offline on most phones. */
export function ReadAloud({ text, lang }: { text: string; lang: string }) {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<"idle" | "playing" | "paused">("idle");
  const [rate, setRate] = useState(1);
  const queue = useRef<string[]>([]);
  const index = useRef(0);
  const stopped = useRef(true);
  const keepAlive = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && (!!nativeTts() || "speechSynthesis" in window));
    return () => {
      stopped.current = true;
      if (keepAlive.current) clearInterval(keepAlive.current);
      nativeTts()?.stop().catch(() => undefined);
      window.speechSynthesis?.cancel();
    };
  }, []);

  if (!supported) return null;

  function pickVoice(): SpeechSynthesisVoice | undefined {
    const voices = window.speechSynthesis.getVoices();
    const want = (LANG[lang] ?? lang).toLowerCase();
    return voices.find((v) => v.lang.toLowerCase().startsWith(want)) ?? voices.find((v) => v.lang.toLowerCase().startsWith("en"));
  }

  function speakNext() {
    if (stopped.current) return;
    if (index.current >= queue.current.length) return finish();
    const native = nativeTts();
    if (native) {
      // In the app: the phone's own speech engine. Each call resolves when the piece has been spoken.
      const at = index.current;
      native.speak({ text: queue.current[at], lang: LANG[lang] ?? lang, rate, category: "playback" })
        .catch(() => undefined)
        .then(() => { if (!stopped.current && index.current === at) { index.current++; speakNext(); } });
      return;
    }
    const u = new SpeechSynthesisUtterance(queue.current[index.current]);
    const voice = pickVoice();
    if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = lang;
    u.rate = rate;
    u.onend = () => { index.current++; speakNext(); };
    u.onerror = (e) => {
      // "interrupted"/"canceled" happen when the user pauses or stops; anything else: skip that piece.
      if (e.error === "interrupted" || e.error === "canceled") return;
      index.current++;
      speakNext();
    };
    window.speechSynthesis.speak(u);
  }

  function finish() {
    stopped.current = true;
    if (keepAlive.current) clearInterval(keepAlive.current);
    setState("idle");
  }

  function play() {
    const native = nativeTts();
    if (native) {
      // Native engines can't pause: stopping and later re-speaking the current piece works the same.
      if (state !== "paused") { queue.current = speechChunks(text); index.current = 0; }
      stopped.current = false;
      setState("playing");
      speakNext();
      return;
    }
    const synth = window.speechSynthesis;
    if (state === "paused") {
      synth.resume();
      setState("playing");
      return;
    }
    synth.cancel();
    queue.current = speechChunks(text);
    index.current = 0;
    stopped.current = false;
    setState("playing");
    speakNext(); // first piece must start inside the tap for iOS
    // Some Android versions stall silently; nudging the engine keeps it going.
    if (keepAlive.current) clearInterval(keepAlive.current);
    keepAlive.current = setInterval(() => { if (synth.speaking && !synth.paused) { synth.pause(); synth.resume(); } }, 10_000);
  }

  function pause() {
    const native = nativeTts();
    if (native) {
      stopped.current = true;
      native.stop().catch(() => undefined);
      setState("paused");
      return;
    }
    window.speechSynthesis.pause();
    setState("paused");
  }

  function stop() {
    stopped.current = true;
    const native = nativeTts();
    if (native) native.stop().catch(() => undefined);
    else window.speechSynthesis.cancel();
    finish();
  }

  const btn = "inline-flex items-center gap-2 rounded-full border border-stone-200 bg-surface px-4 py-2 text-sm font-medium shadow-sm transition hover:border-gold-400 dark:border-stone-700";
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {state === "playing" ? <button onClick={pause} className={btn}>❚❚ Pause</button> : <button onClick={play} className={btn}>▶ {state === "paused" ? "Resume" : "Listen (text-to-speech)"}</button>}
      {state !== "idle" && <button onClick={stop} className={btn}>■ Stop</button>}
      <label className="flex items-center gap-1 text-xs text-stone-500">
        Speed
        <select value={rate} onChange={(e) => setRate(Number(e.target.value))} disabled={state === "playing"} className="rounded-md border border-stone-200 bg-transparent px-1 py-0.5 dark:border-stone-700">
          {[0.8, 1, 1.2, 1.5].map((r) => <option key={r} value={r}>{r}×</option>)}
        </select>
      </label>
    </div>
  );
}
