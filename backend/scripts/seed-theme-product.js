import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding theme context product from user screenshots...');

  // 1. Ensure Sizes up to 5XL exist (Matching user screenshot Image 2)
  const sizesToEnsure = [
    { name: 'XS', displayOrder: 1 },
    { name: 'S', displayOrder: 2 },
    { name: 'M', displayOrder: 3 },
    { name: 'L', displayOrder: 4 },
    { name: 'XL', displayOrder: 5 },
    { name: '2XL', displayOrder: 6 },
    { name: '3XL', displayOrder: 7 },
    { name: '4XL', displayOrder: 8 },
    { name: '5XL', displayOrder: 9 },
  ];

  for (const s of sizesToEnsure) {
    const existing = await prisma.size.findFirst({ where: { name: s.name } });
    if (!existing) {
      await prisma.size.create({ data: s });
      console.log(`Created size: ${s.name}`);
    }
  }

  // 2. Ensure Colors exist (Matching user screenshot Image 2)
  const colorsToEnsure = [
    { name: 'Teal Blue', hex: '#008080' },
    { name: 'Wine', hex: '#722F37' },
    { name: 'Olive', hex: '#556B2F' },
    { name: 'Beige', hex: '#D4C4A8' },
  ];

  for (const c of colorsToEnsure) {
    const existing = await prisma.color.findFirst({ where: { name: c.name } });
    if (!existing) {
      await prisma.color.create({ data: c });
      console.log(`Created color: ${c.name}`);
    }
  }

  // 3. Find Kurta Sets category & subcategory
  let category = await prisma.category.findUnique({ where: { slug: 'kurta-sets' } });
  if (!category) {
    category = await prisma.category.create({
      data: {
        name: 'Kurta Sets',
        slug: 'kurta-sets',
        description: 'Designer Anarkali, straight cut, and sharara sets.',
        displayOrder: 2,
      },
    });
  }

  let subcategory = await prisma.subcategory.findFirst({
    where: { categoryId: category.id, slug: { contains: 'anarkali' } },
  });

  const tealColor = await prisma.color.findFirst({ where: { name: 'Teal Blue' } });
  const wineColor = await prisma.color.findFirst({ where: { name: 'Wine' } });
  const oliveColor = await prisma.color.findFirst({ where: { name: 'Olive' } });
  const beigeColor = await prisma.color.findFirst({ where: { name: 'Beige' } });

  const allSizes = await prisma.size.findMany({
    where: { name: { in: ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'] } },
    orderBy: { displayOrder: 'asc' },
  });

  // 4. Create/Update the Theme Context Product
  const sku = 'MC-KUR-ANR-799';
  const slug = 'womens-rayon-printed-anarkali-kurta-pant-dupatta-set';

  // Upsert base product
  const existingProduct = await prisma.product.findUnique({ where: { sku } });
  if (existingProduct) {
    await prisma.productVariant.deleteMany({ where: { productId: existingProduct.id } });
    await prisma.productImage.deleteMany({ where: { productId: existingProduct.id } });
    await prisma.productVideo.deleteMany({ where: { productId: existingProduct.id } });
    await prisma.product.delete({ where: { id: existingProduct.id } });
  }

  const product = await prisma.product.create({
    data: {
      name: "Women's Rayon Printed Anarkali Kurta and Pant with Dupatta Set",
      slug,
      sku,
      categoryId: category.id,
      subcategoryId: subcategory ? subcategory.id : null,
      shortDescription:
        'Graceful teal blue flared printed Anarkali kurta set with comfort trousers and floral printed dupatta.',
      description:
        "Experience supreme comfort and timeless boutique charm with this Women's Rayon Printed Anarkali Kurta and Pant with Dupatta Set. Featuring an authentic flared silhouette, intricate geometric and floral Jaipuri prints, contrasting border panels, and a coordinating lightweight dupatta. Perfect for festive celebrations, family gatherings, and everyday luxury.",
      fabric: 'Pure Premium Rayon',
      embroidery: 'Traditional Printed Ethnic Motifs with Delicate Gota Lace',
      careInstructions: 'Hand wash or gentle machine wash in cold water with mild detergent.',
      basePrice: 799,
      discountType: 'PERCENT',
      discountValue: 73,
      status: 'PUBLISHED',
      isNewArrival: true,
      isTrending: true,
      isBestSeller: true,
      isFeatured: true,
      soldCount: 2000,
      images: {
        create: [
          // TEAL BLUE (5 Views)
          {
            url: '/uploads/anarkali_teal_blue_main.jpg',
            altText: "Women's Rayon Printed Anarkali Kurta Set - Teal Blue Front Drape",
            isPrimary: true,
            displayOrder: 0,
            colorId: tealColor ? tealColor.id : null,
          },
          {
            url: '/uploads/anarkali_teal_blue_card.jpg',
            altText: "Women's Rayon Printed Anarkali Kurta Ensemble - Teal Blue Side Angle",
            isPrimary: false,
            displayOrder: 1,
            colorId: tealColor ? tealColor.id : null,
          },
          {
            url: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Anarkali Dupatta & Ghera View - Teal Blue",
            isPrimary: false,
            displayOrder: 2,
            colorId: tealColor ? tealColor.id : null,
          },
          {
            url: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Fabric Detail - Teal Blue",
            isPrimary: false,
            displayOrder: 3,
            colorId: tealColor ? tealColor.id : null,
          },
          {
            url: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Anarkali Full Flare Twirl View - Teal Blue",
            isPrimary: false,
            displayOrder: 4,
            colorId: tealColor ? tealColor.id : null,
          },

          // WINE / MAROON (5 Views)
          {
            url: 'https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Anarkali Kurta Set - Wine Maroon Front View",
            isPrimary: false,
            displayOrder: 5,
            colorId: wineColor ? wineColor.id : null,
          },
          {
            url: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Anarkali Kurta Set - Wine 3/4 Drape View",
            isPrimary: false,
            displayOrder: 6,
            colorId: wineColor ? wineColor.id : null,
          },
          {
            url: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Anarkali Kurta Set - Wine Back Drape",
            isPrimary: false,
            displayOrder: 7,
            colorId: wineColor ? wineColor.id : null,
          },
          {
            url: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Fabric Detail - Wine Gota Motifs",
            isPrimary: false,
            displayOrder: 8,
            colorId: wineColor ? wineColor.id : null,
          },
          {
            url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Anarkali Kurta Set - Wine Full Ghera",
            isPrimary: false,
            displayOrder: 9,
            colorId: wineColor ? wineColor.id : null,
          },

          // OLIVE GREEN (5 Views)
          {
            url: 'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Anarkali Kurta Set - Olive Green Front View",
            isPrimary: false,
            displayOrder: 10,
            colorId: oliveColor ? oliveColor.id : null,
          },
          {
            url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Anarkali Kurta Set - Olive Side Profile",
            isPrimary: false,
            displayOrder: 11,
            colorId: oliveColor ? oliveColor.id : null,
          },
          {
            url: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Anarkali Kurta Set - Olive Back Silhouette",
            isPrimary: false,
            displayOrder: 12,
            colorId: oliveColor ? oliveColor.id : null,
          },
          {
            url: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Fabric Detail - Olive Floral Print",
            isPrimary: false,
            displayOrder: 13,
            colorId: oliveColor ? oliveColor.id : null,
          },
          {
            url: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Anarkali Kurta Set - Olive Full Twirl",
            isPrimary: false,
            displayOrder: 14,
            colorId: oliveColor ? oliveColor.id : null,
          },

          // BEIGE (Out of Stock variation preview)
          {
            url: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1200&h=1600&q=85',
            altText: "Women's Rayon Printed Anarkali Kurta Set - Beige (Sold Out)",
            isPrimary: false,
            displayOrder: 15,
            colorId: beigeColor ? beigeColor.id : null,
          },
        ],
      },
      videos: {
        create: [
          {
            url: 'https://assets.mixkit.co/videos/preview/mixkit-fashion-model-in-couture-41551-large.mp4',
            title: "Women's Rayon Printed Anarkali Twirl & Drape Video",
            displayOrder: 0,
          },
        ],
      },
    },
  });

  // 5. Create Variants for Teal Blue, Wine, Olive across S to 5XL (Image 2) + Beige (Out of Stock)
  const variantData = [];
  const inStockColors = [tealColor, wineColor, oliveColor].filter(Boolean);

  for (const col of inStockColors) {
    for (const sz of allSizes) {
      variantData.push({
        productId: product.id,
        sku: `${product.sku}-${col.name.slice(0, 3).toUpperCase()}-${sz.name}`,
        colorId: col.id,
        sizeId: sz.id,
        stock: 25,
        priceOverride: 799,
      });
    }
  }

  // Add Beige variants with stock: 0 to demonstrate out-of-stock color behavior
  if (beigeColor) {
    for (const sz of allSizes) {
      variantData.push({
        productId: product.id,
        sku: `${product.sku}-BEI-${sz.name}`,
        colorId: beigeColor.id,
        sizeId: sz.id,
        stock: 0, // Out of stock
        priceOverride: 799,
      });
    }
  }

  await prisma.productVariant.createMany({ data: variantData });

  console.log(`✓ Successfully seeded theme product: "${product.name}" (ID: ${product.id})`);
  console.log(`  - ${variantData.length} Variants created across ${inStockColors.length + (beigeColor ? 1 : 0)} colors and ${allSizes.length} sizes (S to 5XL)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
