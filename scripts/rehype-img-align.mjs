// Obrázky v článcích: ![Popis|vpravo](...) nebo |vlevo nebo |sirka -> třída img-right / img-left / img-wide.
// Více obrázků za sebou v jednom odstavci = galerie (řeší CSS).
const MAP = { vpravo: 'img-right', right: 'img-right', vlevo: 'img-left', left: 'img-left', sirka: 'img-wide', 'šířka': 'img-wide', wide: 'img-wide' };
export default function rehypeImgAlign() {
  return (tree) => {
    const walk = (node) => {
      if (node.type === 'element' && node.tagName === 'img' && typeof node.properties?.alt === 'string') {
        const m = node.properties.alt.match(/^(.*?)\s*\|\s*([\p{L}]+)\s*$/u);
        if (m && MAP[m[2].toLowerCase()]) {
          node.properties.alt = m[1];
          node.properties.className = [...(node.properties.className || []), MAP[m[2].toLowerCase()]];
        }
        node.properties.loading = 'lazy';
      }
      (node.children || []).forEach(walk);
    };
    walk(tree);
  };
}
