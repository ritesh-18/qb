import type { Product } from '../src/index';

function product(p: Partial<Product> & Pick<Product, 'id' | 'title' | 'brand' | 'category'>): Product {
  return {
    tags: [],
    pricePaise: 99900,
    ratingSum: 40,
    ratingCount: 10,
    popularity: 100,
    inStock: true,
    ...p,
  };
}

/** A small Indian e-commerce catalog. Fresh copy each call so tests can't share state. */
export function catalog(): Product[] {
  return [
    product({ id: 'p01', title: 'Prestige Electric Kettle 1.5L', brand: 'Prestige', category: 'kitchen', tags: ['kettle', 'electric'], pricePaise: 149900, ratingSum: 45, ratingCount: 10, popularity: 900 }),
    product({ id: 'p02', title: 'Pigeon Electric Kettle', brand: 'Pigeon', category: 'kitchen', tags: ['kettle'], pricePaise: 79900, ratingSum: 38, ratingCount: 10, popularity: 1200 }),
    product({ id: 'p03', title: 'Milton Steel Water Bottle 1L', brand: 'Milton', category: 'kitchen', tags: ['bottle', 'steel'], pricePaise: 49900, ratingSum: 42, ratingCount: 10, popularity: 2000 }),
    product({ id: 'p04', title: 'Butterfly Glass Kettle', brand: 'Butterfly', category: 'kitchen', tags: ['kettle', 'glass'], pricePaise: 50000, ratingSum: 0, ratingCount: 0, popularity: 50 }),
    product({ id: 'p05', title: 'Bata Running Shoes', brand: 'Bata', category: 'footwear', tags: ['running', 'sports'], pricePaise: 199900, ratingSum: 40, ratingCount: 10, popularity: 1500 }),
    product({ id: 'p06', title: 'Campus Running Shoes', brand: 'Campus', category: 'footwear', tags: ['running'], pricePaise: 129900, ratingSum: 35, ratingCount: 10, popularity: 1800 }),
    product({ id: 'p07', title: 'Woodland Leather Shoes', brand: 'Woodland', category: 'footwear', tags: ['leather'], pricePaise: 349900, ratingSum: 46, ratingCount: 10, popularity: 700, inStock: false }),
    product({ id: 'p08', title: 'Havells Steam Iron', brand: 'Havells', category: 'appliances', tags: ['iron', 'steam'], pricePaise: 189900, ratingSum: 41, ratingCount: 10, popularity: 600 }),
    product({ id: 'p09', title: 'Bajaj Mixer Grinder 750W', brand: 'Bajaj', category: 'kitchen', tags: ['mixer', 'grinder'], pricePaise: 299900, ratingSum: 43, ratingCount: 10, popularity: 1100 }),
    product({ id: 'p10', title: 'Prestige Pressure Cooker 5L', brand: 'Prestige', category: 'kitchen', tags: ['cooker', 'pressure'], pricePaise: 219900, ratingSum: 47, ratingCount: 10, popularity: 2500 }),
    product({ id: 'p11', title: 'Sparx Sports Shoes', brand: 'Sparx', category: 'footwear', tags: ['sports'], pricePaise: 99900, ratingSum: 30, ratingCount: 10, popularity: 1300 }),
  ];
}

export const ids = (items: Array<{ product: Product }>): string[] => items.map((r) => r.product.id);
