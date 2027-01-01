export function fishIntent(f, method, follow = false) {
  if (follow) return [["Harpoon"]];
  return [["use", f.knife, f.log], ["make", 8889], ["close"], [method]];
}
