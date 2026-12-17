export const productCategories = [
  {
    id: "tableware",
    name: "주방·테이블웨어",
    productIds: ["P01", "P04", "P05", "P07", "P11", "P12"],
  },
  {
    id: "desk",
    name: "문구·데스크",
    productIds: ["P03", "P15", "P17", "P20"],
  },
  {
    id: "outdoor",
    name: "외출·패션소품",
    productIds: ["P02", "P09", "P10", "P14"],
  },
  {
    id: "living",
    name: "홈·리빙",
    productIds: ["P06", "P08", "P13", "P16", "P18", "P19"],
  },
];

export function filterProductsByCategory(products, categoryId) {
  if (categoryId === null) {
    return products.slice();
  }

  const category = productCategories.find(({ id }) => id === categoryId);
  if (!category) {
    throw new RangeError(`상품 분류를 찾을 수 없습니다: ${categoryId}`);
  }

  const productIds = new Set(category.productIds);
  return products.filter(({ id }) => productIds.has(id));
}
