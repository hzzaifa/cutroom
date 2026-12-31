import { describe, expect, it } from "vitest";
import { editLayer } from "./editLayer.ts";

const SCENE = `<!-- <p>not me</p> -->
<div data-name="Box" style='color:red;background:url("a;b.png")'>
  <p>One</p>
  <p>Two</p>
</div>`;

describe("editLayer", () => {
  it("changes only the words it was asked to", () => {
    expect(editLayer(SCENE, 1, { text: "A < B\nC" })).toBe(
      SCENE.replace("<p>One</p>", "<p>A &lt; B<br>C</p>"),
    );
  });

  it("keeps semicolons inside url() when it changes a style", () => {
    const edited = editLayer(SCENE, 0, { style: { color: "blue", animationDelay: ".4s" } });
    expect(edited).toContain(
      'style="color: blue; background: url(&quot;a;b.png&quot;); animation-delay: .4s"',
    );
  });

  it("drops a style property on null, and the attribute when nothing is left", () => {
    expect(editLayer('<p style="color: red">x</p>', 0, { style: { color: null } })).toBe(
      "<p>x</p>",
    );
  });

  it("changes text and style in one call", () => {
    expect(editLayer("<p>x</p>", 0, { text: "longer", style: { color: "red" } })).toBe(
      '<p style="color: red">longer</p>',
    );
  });

  it("removes an element together with nested ones of the same kind", () => {
    const source = "<div>a<div>b</div></div><p>c</p>";
    expect(editLayer(source, 0, { remove: true })).toBe("<p>c</p>");
  });

  it("refuses to set text on an element that holds others", () => {
    expect(() => editLayer(SCENE, 0, { text: "x" })).toThrow("holds other elements");
  });

  it("says so when the layer does not exist", () => {
    expect(() => editLayer(SCENE, 9, { text: "x" })).toThrow("no layer 9");
  });
});
