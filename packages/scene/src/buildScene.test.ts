import { describe, expect, it } from "vitest";
import { buildScene } from "./buildScene.ts";
import { describeLayers } from "./layers.ts";
import { readProps } from "./props.ts";

const PROPS = '<script type="application/json" data-props>{"head":"Hi","size":4}</script>';
const config = {
  width: 100,
  height: 100,
  fps: 30,
  dur: 2,
  moments: { cues: { "First drop!": 1.5 }, words: [] },
};
const build = (source: string, props = {}) =>
  buildScene({ source, props, config, runtimeUrl: "/runtime.js" });

describe("buildScene", () => {
  it("runs the clock script before the scene's own code", () => {
    const html = build("<script>mine()</script>");
    expect(html.indexOf("/runtime.js")).toBeGreaterThan(0);
    expect(html.indexOf("/runtime.js")).toBeLessThan(html.indexOf("mine()"));
  });

  it("fills props in markup and styles, but not in scripts", () => {
    const source = `${PROPS}<style>p{width:{{size}}px}</style><p>{{head}}</p><script>"{{head}}"</script>`;
    const html = build(source, { head: "A & B" });
    expect(html).toContain("width:4px");
    expect(html).toContain('<p data-cr="0">A &amp; B</p>');
    expect(html).toContain('<script>"{{head}}"</script>');
  });

  it("can't be broken out of by a prop value", () => {
    const html = build(`${PROPS}<p>{{head}}</p>`, { head: "</script><b>" });
    expect(html).not.toContain("</script><b>");
  });

  it("gives markers to the styles", () => {
    expect(build("<p>x</p>")).toContain("--cue-first-drop:1.5s");
  });

  it("adds to a scene that brings its own head", () => {
    const html = build("<html><head><title>x</title></head><body></body></html>");
    expect(html.match(/<head/g)).toHaveLength(1);
  });
});

describe("readProps", () => {
  it("guesses the type of short definitions", () => {
    const source = '<script data-props>{"a":"x","b":2,"c":"#fff"}</script>';
    expect(readProps(source)).toEqual({
      a: { type: "text", value: "x" },
      b: { type: "number", value: 2 },
      c: { type: "color", value: "#fff" },
    });
  });

  it("explains broken JSON", () => {
    expect(() => readProps("<script data-props>{oops</script>")).toThrow("not valid JSON");
  });
});

describe("describeLayers", () => {
  it("names layers by data-name, id, class, then tag", () => {
    const source = '<p data-name="Head">a</p><p id="b">b</p><p class="c d">c</p><p>d</p>';
    expect(describeLayers(source).map((layer) => layer.name)).toEqual(["Head", "b", "c", "p"]);
  });
});
