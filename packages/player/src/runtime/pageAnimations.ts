/** Animations the browser would run by itself. We pause them all and set their time instead. */

/** A GSAP timeline, a Lottie player or a Web Animation. */
export interface ExternalPlayer {
  pause?(): unknown;
  goToAndStop?(milliseconds: number): unknown;
  seek?(seconds: number): unknown;
  currentTime?: unknown;
}

/** Give up on a video that does not answer after this long, in milliseconds. */
const VIDEO_TIMEOUT = 3000;

/** A finished animation drops out of getAnimations(), and we still need it to scrub back. */
const knownAnimations = new Set<Animation>();

export function seekExternalPlayer(player: ExternalPlayer, time: number): void {
  if (player.goToAndStop) player.goToAndStop(time * 1000);
  else if (player.seek) player.seek(time);
  else player.currentTime = time * 1000;
}

/** Returns what still has to finish before the frame is right. */
export function seekPageAnimations(time: number): Promise<unknown>[] {
  seekWebAnimations(time);
  seekSvgAnimations(time);
  return seekVideos(time);
}

function seekWebAnimations(time: number): void {
  for (const animation of document.getAnimations()) {
    if (animation instanceof CSSTransition) animation.finish();
    else knownAnimations.add(animation);
  }
  for (const animation of knownAnimations) {
    const { effect } = animation;
    const target = effect instanceof KeyframeEffect ? effect.target : null;
    if (target && !target.isConnected) {
      knownAnimations.delete(animation);
      continue;
    }
    if (animation.playState !== "paused") animation.pause();
    animation.currentTime = time * 1000;
  }
}

function seekSvgAnimations(time: number): void {
  for (const svg of document.querySelectorAll("svg")) {
    if (!svg.querySelector("animate,animateTransform,animateMotion,set")) continue;
    svg.pauseAnimations();
    svg.setCurrentTime(time);
  }
}

function seekVideos(time: number): Promise<unknown>[] {
  const pending: Promise<unknown>[] = [];
  for (const video of document.querySelectorAll("video")) {
    video.muted = true;
    video.pause();
    const wanted =
      video.loop && video.duration ? time % video.duration : Math.min(time, video.duration || time);
    if (Math.abs(video.currentTime - wanted) <= 0.001) continue;
    pending.push(
      new Promise<void>((resolve) => {
        video.addEventListener("seeked", () => resolve(), { once: true });
        setTimeout(resolve, VIDEO_TIMEOUT);
        video.currentTime = wanted;
      }),
    );
  }
  return pending;
}
