import type { Asset, Clip } from "@cutroom/contracts/project";
import { createElement } from "./dom.ts";
import { effectsFilter, maskCss } from "./effects.ts";
import { hasValue, valueAt } from "./keyframes.ts";
import { computePose, type Pose } from "./pose.ts";
import { SvgEffects } from "./svgEffects.ts";
import { clipTransform, parentTransform } from "./transform.ts";
import { createView } from "./views/createView.ts";
import type { ClipView, ViewContext } from "./views/view.ts";

const WRAPPER_CSS =
  "position:absolute;inset:0;display:grid;place-items:center;visibility:hidden;transform-origin:50% 50%";

const NO_LOOK = { opacity: "", clipPath: "", maskImage: "", maskComposite: "", filter: "" };

/** One clip on screen: a wrapper that is moved around, with the clip's current view inside. */
export class ClipNode {
  readonly wrapper: HTMLElement;
  view: ClipView | undefined;
  /** Resolves when the newest view can draw, or has failed. */
  ready: Promise<void> = Promise.resolve();
  private readonly effects: SvgEffects;
  private signature: string | undefined;
  private pending: ClipView | undefined;
  private readonly context: ViewContext;

  constructor(context: ViewContext, clip: Clip, parent: HTMLElement) {
    this.context = context;
    this.wrapper = createElement("div", WRAPPER_CSS, parent);
    this.wrapper.dataset.clip = clip.id;
    this.effects = new SvgEffects(this.wrapper, clip.id);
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
    const { project } = this.context;
    const { style } = this.wrapper;
    const pose = computePose(clip, clipTime, project);
    style.zIndex = String(layer);
    style.transform =
      parentTransform(project, clip, clip.start + clipTime) + clipTransform(clip, clipTime, pose);
    style.mixBlendMode = clip.blend || "";
    this.applyLook(clip, clipTime, pose);
    const sourceTime = hasValue(clip, "time")
      ? valueAt(clip, "time", clipTime)
      : (clip.in || 0) + clipTime * (clip.speed || 1);
    const drawing = this.view?.draw(clip, { clipTime, sourceTime });
    style.visibility = "visible";
    return drawing;
  }

  private applyLook(clip: Clip, clipTime: number, pose: Pose): void {
    const { project } = this.context;
    const svg = this.effects.update(clip, clipTime, project);
    const filter = effectsFilter(clip, clipTime, pose.blur, svg);
    const mask = maskCss(clip, clipTime, project);
    const opacity = String(pose.opacity);
    const clipPath = svg.path || pose.clipPath;
    const look = { opacity, clipPath, maskImage: mask.image, maskComposite: mask.composite };
    const inside = this.view?.element;
    if (!clip.adjust || !inside) {
      Object.assign(this.wrapper.style, look, { filter });
      return;
    }
    Object.assign(this.wrapper.style, NO_LOOK);
    /* On the wrapper these would cut the clip off from what is behind it. */
    Object.assign(inside.style, look, { backdropFilter: filter });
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
