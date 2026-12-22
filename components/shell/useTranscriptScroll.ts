import { useCallback, useLayoutEffect, useRef, useState } from "react";

import type { Transmission } from "@/components/scope/useSegmenter";
import type { TranscriptEntry } from "@/components/scope/useTranscripts";

const NEAR_BOTTOM_PX = 32;

/** A full queue changes identity without changing length. Content can also
 * grow when a pending transcription resolves or the column width changes. */
export function useTranscriptScroll(
  clips: Transmission[],
  entries: Map<string, TranscriptEntry>,
  visible: boolean,
) {
  const listRef = useRef<HTMLOListElement>(null);
  const stick = useRef(true);
  const size = useRef({ width: 0, height: 0 });
  const [away, setAway] = useState(false);
  if (!clips.length && away) setAway(false);

  const onScroll = useCallback(() => {
    const list = listRef.current;
    if (!list?.clientHeight) return;
    // Scroll anchoring can run before ResizeObserver during rotation.
    if (stick.current && (size.current.width !== list.clientWidth || size.current.height !== list.clientHeight)) {
      list.scrollTop = list.scrollHeight;
      return;
    }
    stick.current = list.scrollHeight - list.scrollTop - list.clientHeight <= NEAR_BOTTOM_PX;
    setAway(!stick.current);
  }, []);

  const scrollToLatest = useCallback(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
    stick.current = true;
    setAway(false);
  }, []);

  const pauseFollow = useCallback(() => {
    stick.current = false;
    setAway(true);
  }, []);

  useLayoutEffect(() => {
    if (!clips.length) {
      stick.current = true;
      return;
    }
    const list = listRef.current;
    if (!list || !visible) return;
    const follow = () => {
      size.current = { width: list.clientWidth, height: list.clientHeight };
      if (!stick.current && list.scrollHeight <= list.clientHeight && !list.contains(document.activeElement)) {
        stick.current = true;
        setAway(false);
      }
      if (stick.current) list.scrollTop = list.scrollHeight;
    };
    follow();
    const observer = new ResizeObserver(follow);
    observer.observe(list);
    return () => observer.disconnect();
  }, [clips, entries, visible]);

  return { listRef, onScroll, away: away && clips.length > 0, scrollToLatest, pauseFollow };
}
