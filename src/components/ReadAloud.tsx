"use client";
import { useEffect, useState } from "react";

/** Text-to-speech using the device's built-in voices (Web Speech API) – free and works offline on most phones. */
export function ReadAloud({ text, lang }: { text: string; lang: string }) {
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    setSupported("speechSynthesis" in window);
    return () => window.speechSynthesis?.cancel();
  }, []);

  if (!supported) return null;

  function toggle() {
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
    setSpeaking(true);
  }

  return (
    <button onClick={toggle} className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-surface px-4 py-2 text-sm font-medium shadow-sm transition hover:border-gold-400 dark:border-stone-700">
      {speaking ? "■ Stop listening" : "▶ Listen (text-to-speech)"}
    </button>
  );
}
