/**
 * Play/stop button for assistant-message TTS playback. Reads shared status
 * from `useAudioPlayerStore` (audio itself lives in `useTtsPlayer`); progress
 * and failures surface as stacked toasts via `toastManager`.
 */
import { memo, useEffect, useEffectEvent, useRef } from "react";
import { Loader2Icon, Volume2Icon, VolumeXIcon } from "lucide-react";
import { type MessageId } from "@t3tools/contracts/baseSchemas";
import { type ScopedThreadRef } from "@t3tools/contracts/environment";
import { Button } from "../ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { cn } from "~/lib/utils";
import { useAudioPlayerStore } from "~/audioPlayerStore";
import { useTtsPlayer } from "~/hooks/useTtsPlayer";
import { clearSpokenQueue } from "~/spokenPlaybackQueue";
import { stackedThreadToast, toastManager, type ToastId } from "../ui/toast";
import { READ_FROM_HERE_HINT } from "./TtsParagraphHighlight";

export const MessagePlayButton = memo(function MessagePlayButton({
  messageId,
  text,
  threadRef,
  threadTitle,
  size = "xs",
  variant = "outline",
  className,
}: {
  messageId: MessageId;
  text: string;
  threadRef: ScopedThreadRef | null;
  /** Title of the thread this message belongs to, shown by the global player. */
  threadTitle?: string | undefined;
  size?: "xs" | "icon-xs";
  variant?: "outline" | "ghost";
  className?: string;
}) {
  const wakingToastRef = useRef<ToastId | null>(null);
  const { play, stop } = useTtsPlayer();
  const status = useAudioPlayerStore((s) => s.status);
  const playingId = useAudioPlayerStore((s) => s.playingMessageId);
  const error = useAudioPlayerStore((s) => s.error);
  const errorMessageId = useAudioPlayerStore((s) => s.errorMessageId);

  const isThis = playingId === messageId;
  const isLoading = isThis && (status === "loading" || status === "waking");
  const isWaking = isThis && status === "waking";
  const isPlaying = isThis && status === "playing";
  const isActive = isLoading || isPlaying;

  const closeWakingToast = useEffectEvent(() => {
    if (wakingToastRef.current !== null) {
      toastManager.close(wakingToastRef.current);
      wakingToastRef.current = null;
    }
  });

  // While the speech engine loads or the local server wakes, show a persistent
  // toast; close it once this message leaves the waking state (started, failed,
  // or superseded).
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The waking toast mirrors the module-level audio store.
  useEffect(() => {
    if (!isWaking) {
      closeWakingToast();
      return;
    }
    if (wakingToastRef.current === null) {
      wakingToastRef.current = toastManager.add(
        stackedThreadToast({
          type: "loading",
          title: "Preparing speech",
          description:
            "Loading the voice model. The first playback downloads 44 MB, then the browser keeps it.",
          timeout: 0,
        }),
      );
    }
  }, [isWaking]);

  // Clean up on unmount so the toast never outlives the button that opened it.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Cleanup for a toast raised outside React runs on unmount only.
  useEffect(() => closeWakingToast, []);

  // Surface a failure once per error transition as a plain stacked toast.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A playback failure is raised from the audio store, once per error.
  useEffect(() => {
    if (error === null || errorMessageId !== messageId) return;
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title: "TTS playback failed",
        description: error,
        timeout: 6000,
      }),
    );
  }, [error, errorMessageId, messageId]);

  const Icon = isLoading ? Loader2Icon : isPlaying ? VolumeXIcon : Volume2Icon;
  const label = isActive ? "Stop playback" : "Play with TTS";
  const trimmed = text.trim();

  const handleClick = () => {
    if (isActive) {
      stop();
      return;
    }
    // A user-initiated play takes over from any queued agent speech.
    clearSpokenQueue();
    void play(messageId, trimmed, threadRef, threadTitle).catch(() => {
      // Error already surfaced via the store + effect above.
    });
  };

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            disabled={trimmed.length === 0}
            onClick={handleClick}
            type="button"
            size={size}
            variant={variant}
            className={cn(className)}
          />
        }
      >
        <Icon className={cn("size-3", isLoading && "animate-spin")} />
      </TooltipTrigger>
      <TooltipPopup>
        <p>{label}</p>
        {isActive ? null : <p className="text-muted-foreground">{READ_FROM_HERE_HINT}</p>}
      </TooltipPopup>
    </Tooltip>
  );
});
