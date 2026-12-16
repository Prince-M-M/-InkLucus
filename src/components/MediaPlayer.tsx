"use client";

/**
 * Audio/video player without download, picture-in-picture or remote-playback buttons, and with the
 * right-click menu disabled. The file streams through /api/media so its storage link stays private.
 * (No web player can stop a determined screen recorder; this removes the easy ways to save a file.)
 */
export function MediaPlayer({ src, kind, title }: { src: string; kind: "AUDIO" | "VIDEO"; title: string }) {
  const common = {
    src,
    controls: true,
    preload: "none" as const,
    controlsList: "nodownload noplaybackrate noremoteplayback",
    disableRemotePlayback: true,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    "aria-label": title,
  };
  return kind === "AUDIO"
    ? <audio {...common} className="w-full" />
    : <video {...common} disablePictureInPicture playsInline className="w-full rounded" />;
}
