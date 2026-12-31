import type { Asset, Clip } from "@cutroom/contracts/project";
import { createElement } from "./dom.ts";
import { computePose, poseTransform } from "./pose.ts";
import { createView } from "./views/createView.ts";
import type { ClipView, ViewContext } from "./views/view.ts";

const WRAPPER_CSS =
  "position:absolute;inset:0;display:grid;place-items:center;visibility:hidden;transform-origin:50% 50%";

/** One clip on screen: a wrapper that is moved around, with the clip's current view inside. */
export class ClipNode {
  readonly wrapper: HTMLElement;
  view: ClipView | undefined;
  /** Resolves when the newest view can draw, or has failed. */
  ready: Promise<void> = Promise.resolve();
  private signature: string | undefined;
  private pending: ClipView | undefined;
  private readonly context: ViewContext;

  constructor(context: ViewContext, clip: Clip, parent: HTMLElement) {
    this.context = context;
    this.wrapper = createElement("div", WRAPPER_CSS, parent);
    this.wrapper.dataset.clip = clip.id;
  }

  /** Loads a new view when the clip's source changed. Returns whether it did. */
  update(clip: Clip, asset: Asset | undefined, signature: string): boolean {
    if (signature === this.signature) return false;
    this.signature = signature;
    const view = createView(this.context, clip, this.wrapper, asset);
    if (this.view) view.element.style.visibility = "hidden";
    this.pending = view;
    this.ready = view.ready.then(
      () => this.settle(view),
      (error: Error) => {
        view.error = error.message;
        return this.settle(view);
      },
    );
    return true;
  }

  /** A changed clip takes the old one's place only when it can draw, so edits don't flash. */
  private settle(view: ClipView): Promise<void> | void {
    if (this.pending !== view) {
      view.element.remove();
      return this.ready;
    }
    this.view?.element.remove();
    view.element.style.visibility = "";
    this.view = view;
    this.pending = undefined;
  }

  draw(clip: Clip, clipTime: number, layer: number): unknown {
    const { style } = this.wrapper;
    const pose = computePose(clip, clipTime, this.context.project);
    style.zIndex = String(layer);
    style.transform = poseTransform(pose);
    style.opacity = String(pose.opacity);
    style.filter = [clip.filter, pose.blur ? `blur(${pose.blur}px)` : ""].filter(Boolean).join(" ");
    style.clipPath = pose.clipPath;
    style.mixBlendMode = clip.blend || "";
    const sourceTime = (clip.in || 0) + clipTime * (clip.speed || 1);
    const drawing = this.view?.draw(clip, { clipTime, sourceTime });
    style.visibility = "visible";
    return drawing;
  }

  hide(): void {
    if (this.wrapper.style.visibility === "hidden") return;
    this.wrapper.style.visibility = "hidden";
    this.view?.stop?.();
  }

  remove(): void {
    this.wrapper.remove();
  }
}
