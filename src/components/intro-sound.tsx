import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { INTRO_SRC } from "@/lib/app-meta";

/**
 * Plays the load-screen sting only while this component is mounted.
 * Browsers start it muted; the button is the gesture that unmutes it.
 * If the file is missing, the button stays quiet.
 */
export function IntroSound() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [armed, setArmed] = useState(false);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = true;
    audio.src = INTRO_SRC;
    const onError = () => setMissing(true);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("error", onError);
      audio.pause();
    };
  }, []);

  function toggle() {
    const audio = audioRef.current;
    if (!audio || missing) return;
    if (armed) {
      audio.pause();
      audio.muted = true;
      setArmed(false);
      return;
    }
    audio.muted = false;
    void audio
      .play()
      .then(() => setArmed(true))
      .catch(() => setMissing(true));
  }

  return (
    <>
      <button
        type="button"
        className="intro-sound"
        aria-pressed={armed}
        aria-label={armed ? "Stop the intro sound" : "Play the intro sound"}
        onClick={toggle}
      >
        {armed ? <Volume2 size={16} /> : <VolumeX size={16} />}
        <span>Sound</span>
      </button>
      <audio ref={audioRef} preload="auto" muted playsInline className="hidden" />
    </>
  );
}
