import { PrismaClient, AdminRole, ProductStatus, DiscountType, BannerType, OrderStatus, EnquiryStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  console.log('[Seed] Starting database seeding for MUSKAN COLLECTION...');

  // 1. Super Admin
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@muskancollection.com';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ChangeThisNow!123';
  const passwordHash = await bcrypt.hash(adminPassword, 12);

  const admin = await prisma.admin.upsert({
    where: { email: adminEmail },
    update: {
      passwordHash,
      name: 'Piyush Jethani (Founder & Admin)',
      role: AdminRole.SUPER_ADMIN,
      isActive: true,
    },
    create: {
      email: adminEmail,
      passwordHash,
      name: 'Piyush Jethani (Founder & Admin)',
      role: AdminRole.SUPER_ADMIN,
      isActive: true,
    },
  });
  console.log(`[Seed] Super Admin created: ${admin.email}`);

  // 2. Shop Settings
  await prisma.shopSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      shopName: 'Muskan Collection',
      founderName: 'Piyush Jethani',
      tagline: 'Elegance in Every Thread',
      sinceYear: '2015',
      phone: '+91 98293 56967',
      alternatePhone: '+91 98200 54321',
      whatsappNumber: '+91 98293 56967',
      email: 'contact@muskancollection.com',
      address: 'Shop No. 12-14, Heritage Couture Plaza, Fashion Street, Fort',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400001',
      googleMapsEmbedUrl: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3773.882147321289!2d72.8315183!3d18.9366679!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3be7d1dfc0b435b5%3A0x892a012678881f14!2sFashion%20St%2C%20Azad%20Maidan%2C%20Fort%2C%20Mumbai%2C%20Maharashtra%20400001!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin',
      googleMapsDirectionsUrl: 'https://maps.google.com/?q=Fashion+Street+Fort+Mumbai',
      announcementText: 'Free Shipping on Orders Above ₹25,000 | Festival Collection Now Live!',
      announcementActive: true,
      trustStrip: [
        { title: 'Premium Collection', subtitle: 'Curated Designs', icon: 'gem' },
        { title: 'Trusted Boutique', subtitle: 'Since 2015', icon: 'shield-check' },
        { title: 'Pan India Delivery', subtitle: 'Across India', icon: 'truck' },
        { title: 'Custom Inquiries', subtitle: 'Call / WhatsApp', icon: 'message-circle' },
      ],
      freeShippingThreshold: 25000,
      standardShippingCharge: 250,
      instagramUrl: 'https://instagram.com/muskancollection',
      facebookUrl: 'https://facebook.com/muskancollection',
      youtubeUrl: 'https://youtube.com/@muskancollection',
      pinterestUrl: 'https://pinterest.com/muskancollection',
      blockedPincodes: ['000000'],
      extraChargePincodes: [{ prefix: '19', charge: 500 }],
      footerAboutText: 'Muskan Collection brings you authentic, opulent Indian ethnic wear and contemporary couture designed for timeless celebrations. Trusted boutique since 2015, founded by Piyush Jethani.',
    },
  });
  console.log('[Seed] Shop settings initialized.');

  // 3. Colors
  const colorsData = [
    { name: 'Ivory', hex: '#FFFFF0' },
    { name: 'Rose Pink', hex: '#FF66CC' },
    { name: 'Blush Pink', hex: '#FFB6C1' },
    { name: 'Mint Green', hex: '#98FF98' },
    { name: 'Royal Blue', hex: '#4169E1' },
    { name: 'Navy Blue', hex: '#000080' },
    { name: 'Burgundy', hex: '#800020' },
    { name: 'Wine', hex: '#722F37' },
    { name: 'Emerald Green', hex: '#50C878' },
    { name: 'Mustard Yellow', hex: '#E1AD01' },
    { name: 'Champagne Gold', hex: '#D4AF37' },
    { name: 'Plum', hex: '#8E4585' },
    { name: 'Salmon Pink', hex: '#FA8072' },
    { name: 'Brown', hex: '#8B4513' },
    { name: 'Teal Blue', hex: '#008080' },
    { name: 'Olive', hex: '#556B2F' },
  ];

  const colors = {};
  for (const c of colorsData) {
    const record = await prisma.color.upsert({
      where: { id: `color-${c.name.toLowerCase().replace(/\s+/g, '-')}` },
      update: { name: c.name, hex: c.hex },
      create: { id: `color-${c.name.toLowerCase().replace(/\s+/g, '-')}`, name: c.name, hex: c.hex },
    });
    colors[c.name] = record;
  }
  console.log(`[Seed] ${Object.keys(colors).length} Colors created.`);

  // 4. Sizes
  const sizesData = [
    { name: 'XS', displayOrder: 1 },
    { name: 'S', displayOrder: 2 },
    { name: 'M', displayOrder: 3 },
    { name: 'L', displayOrder: 4 },
    { name: 'XL', displayOrder: 5 },
    { name: 'XXL', displayOrder: 6 },
    { name: '2XL', displayOrder: 7 },
    { name: '3XL', displayOrder: 8 },
    { name: '4XL', displayOrder: 9 },
    { name: '5XL', displayOrder: 10 },
    { name: 'Free Size', displayOrder: 11 },
  ];

  const sizes = {};
  for (const s of sizesData) {
    const record = await prisma.size.upsert({
      where: { id: `size-${s.name.toLowerCase().replace(/\s+/g, '-')}` },
      update: { name: s.name, displayOrder: s.displayOrder },
      create: { id: `size-${s.name.toLowerCase().replace(/\s+/g, '-')}`, name: s.name, displayOrder: s.displayOrder },
    });
    sizes[s.name] = record;
  }
  console.log(`[Seed] ${Object.keys(sizes).length} Sizes created.`);

  // 5. Occasions
  const occasionsData = [
    { name: 'Bridal', slug: 'bridal', image: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80', displayOrder: 1 },
    { name: 'Wedding', slug: 'wedding', image: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80', displayOrder: 2 },
    { name: 'Party', slug: 'party', image: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=800&q=80', displayOrder: 3 },
    { name: 'Festive', slug: 'festive', image: 'https://images.unsplash.com/photo-1609357605129-26f69add5d6e?auto=format&fit=crop&w=800&q=80', displayOrder: 4 },
    { name: 'Casual', slug: 'casual', image: 'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=800&q=80', displayOrder: 5 },
    { name: 'Reception', slug: 'reception', image: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=800&q=80', displayOrder: 6 },
  ];

  const occasions = {};
  for (const o of occasionsData) {
    const record = await prisma.occasion.upsert({
      where: { slug: o.slug },
      update: { name: o.name, image: o.image, displayOrder: o.displayOrder, isActive: true },
      create: { name: o.name, slug: o.slug, image: o.image, displayOrder: o.displayOrder, isActive: true },
    });
    occasions[o.slug] = record;
  }
  console.log(`[Seed] ${Object.keys(occasions).length} Occasions created.`);

  // 6. Festivals
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
  const festivalsData = [
    { name: 'Diwali Collection', slug: 'diwali', banner: 'https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=1200&q=80', description: 'Sparkle in royal silks and golden embroideries this Deepavali.' },
    { name: 'Wedding Season', slug: 'wedding-season', banner: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1200&q=80', description: 'Couture bridal and bridesmaid ensembles tailored to majesty.' },
    { name: 'Navratri Special', slug: 'navratri', banner: 'https://images.unsplash.com/photo-1609357605129-26f69add5d6e?auto=format&fit=crop&w=1200&q=80', description: 'Vibrant mirror-work and flare for nine nights of celebration.' },
    { name: 'Eid Collection', slug: 'eid', banner: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=1200&q=80', description: 'Graceful pastels, organza layers, and opulent sharara sets.' },
  ];

  const festivals = {};
  for (const f of festivalsData) {
    const record = await prisma.festival.upsert({
      where: { slug: f.slug },
      update: { name: f.name, banner: f.banner, description: f.description, startDate: now, endDate: nextMonth, isActive: true },
      create: { name: f.name, slug: f.slug, banner: f.banner, description: f.description, startDate: now, endDate: nextMonth, isActive: true },
    });
    festivals[f.slug] = record;
  }
  console.log(`[Seed] ${Object.keys(festivals).length} Festivals created.`);

  // 7. Categories & Subcategories (Mughal arch styles on homepage)
  const categoriesData = [
    {
      name: 'Lehengas',
      slug: 'lehengas',
      description: 'Handcrafted royal lehengas with zardozi and silk embellishments',
      image: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=600&h=800&q=80',
      displayOrder: 1,
      subcategories: ['Bridal Lehengas', 'Velvet Lehengas', 'Floral Lehengas', 'A-Line Lehengas'],
    },
    {
      name: 'Sarees',
      slug: 'sarees',
      description: 'Timeless Banarasi, Kanjeevaram, and Organza designer sarees',
      image: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=600&h=800&q=80',
      displayOrder: 2,
      subcategories: ['Silk Sarees', 'Organza Sarees', 'Chiffon Sarees', 'Embroidered Sarees'],
    },
    {
      name: 'Kurta Sets',
      slug: 'kurta-sets',
      description: 'Luxury ready-to-wear kurta sets with dupattas and culottes',
      image: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=600&h=800&q=80',
      displayOrder: 3,
      subcategories: ['Anarkali', 'Straight Cut', 'Sharara Sets', 'A-Line'],
    },
    {
      name: 'Suits',
      slug: 'suits',
      description: 'Elegant stitched suits with hand embroidery and resham work',
      image: 'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=600&h=800&q=80',
      displayOrder: 4,
      subcategories: ['Palazzo Suits', 'Pant Suits', 'Churidar Suits'],
    },
    {
      name: 'Gowns',
      slug: 'gowns',
      description: 'Contemporary Indo-western gowns for gala evenings and receptions',
      image: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=600&h=800&q=80',
      displayOrder: 5,
      subcategories: ['Bridal Gowns', 'Cocktail Gowns', 'Cape Gowns'],
    },
    {
      name: 'Western Wear',
      slug: 'western-wear',
      description: 'Chic silhouettes blended with luxury craftsmanship',
      image: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=600&h=800&q=80',
      displayOrder: 6,
      subcategories: ['Co-ord Sets', 'Tunic Dresses', 'Statement Jackets'],
    },
    {
      name: 'Bridal',
      slug: 'bridal',
      description: 'Regal bridal heirlooms crafted for a once-in-a-lifetime bride',
      image: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=600&h=800&q=80',
      displayOrder: 7,
      subcategories: ['Trousseau Essentials', 'Bridal Dupattas', 'Heirloom Sets'],
    },
  ];

  const categories = {};
  const subcategories = {};

  for (const cat of categoriesData) {
    const cRecord = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, description: cat.description, image: cat.image, displayOrder: cat.displayOrder, isActive: true },
      create: { name: cat.name, slug: cat.slug, description: cat.description, image: cat.image, displayOrder: cat.displayOrder, isActive: true },
    });
    categories[cat.slug] = cRecord;

    for (let i = 0; i < cat.subcategories.length; i++) {
      const subName = cat.subcategories[i];
      const subSlug = `${cat.slug}-${subName.toLowerCase().replace(/\s+/g, '-')}`;
      const subRecord = await prisma.subcategory.upsert({
        where: { slug: subSlug },
        update: { name: subName, categoryId: cRecord.id, displayOrder: i + 1, isActive: true },
        create: { name: subName, slug: subSlug, categoryId: cRecord.id, displayOrder: i + 1, isActive: true },
      });
      subcategories[subSlug] = subRecord;
    }
  }
  console.log(`[Seed] ${Object.keys(categories).length} Categories and subcategories created.`);

  // 8. Hero Banners
  const bannersData = [
    {
      title: 'The Royal Couture Edit 2026',
      subtitle: 'Discover Timeless Ethnic Elegance Handcrafted in Pure Silk & Zari',
      ctaText: 'Explore Collection →',
      ctaUrl: '/collections',
      imageUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=1920&q=85',
      mobileImageUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=85',
      displayOrder: 1,
    },
    {
      title: 'Heritage Bridal Masterpieces',
      subtitle: 'Opulent Velvets and Hand-Cut Sequins For Your Dream Wedding',
      ctaText: 'View Bridal Wear →',
      ctaUrl: '/category/bridal',
      imageUrl: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1920&q=85',
      mobileImageUrl: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=85',
      displayOrder: 2,
    },
    {
      title: 'Celebration Shararas & Gowns',
      subtitle: 'Effortless Drapes, Pastel Tones & Exquisite Mirror Artistry',
      ctaText: 'Shop New Arrivals →',
      ctaUrl: '/new-arrivals',
      imageUrl: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=1920&q=85',
      mobileImageUrl: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=800&q=85',
      displayOrder: 3,
    },
  ];

  for (const b of bannersData) {
    await prisma.banner.create({
      data: {
        title: b.title,
        subtitle: b.subtitle,
        ctaText: b.ctaText,
        ctaUrl: b.ctaUrl,
        imageUrl: b.imageUrl,
        mobileImageUrl: b.mobileImageUrl,
        displayOrder: b.displayOrder,
        isActive: true,
      },
    });
  }
  console.log('[Seed] 3 Hero banners created.');

  // 9. Sample Products (26 products covering all categories and screenshot names)
  const productsList = [
    {
      name: 'Ivory Embroidered Lehenga',
      slug: 'ivory-embroidered-lehenga',
      sku: 'MC-LEH-001',
      categorySlug: 'lehengas',
      subSlug: 'lehengas-bridal-lehengas',
      basePrice: 145000,
      fabric: 'Pure Raw Silk with Organza Dupatta',
      embroidery: 'Hand Embroidery with Dabka, Zardozi and Pearl Work',
      careInstructions: 'Strictly Dry Clean Only. Store in muslin cloth.',
      shortDescription: 'Regal ivory raw silk lehenga featuring intricate heritage dabka and pearl embroidery.',
      description: 'An ethereal ensemble inspired by royal Rajputana heritage. Featuring a hand-embroidered flared lehenga skirt with gold bullion wire work, matched with a structured sweetheart-neck blouse and a gossamer organza dupatta adorned with scalloped edges.',
      primaryColor: 'Ivory',
      secondaryColors: ['Rose Pink', 'Champagne Gold'],
      isNewArrival: true,
      isTrending: true,
      isFeatured: true,
      soldCount: 14,
      imageUrls: [
        'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&h=1200&q=85',
        'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['bridal', 'wedding'],
      festivals: ['wedding-season', 'diwali'],
    },
    {
      name: 'Rose Pink Couture Set',
      slug: 'rose-pink-couture-set',
      sku: 'MC-KUR-002',
      categorySlug: 'kurta-sets',
      subSlug: 'kurta-sets-anarkali',
      basePrice: 135000,
      fabric: 'Tissue Silk and Chiffon',
      embroidery: 'Fine Resham and Sequins Embroidery',
      careInstructions: 'Dry clean only. Gentle iron on reverse.',
      shortDescription: 'Floor-length rose pink anarkali kurta set with matching churidar and sequined dupatta.',
      description: 'Crafted in luminous tissue silk, this blush rose ensemble offers a gracefully fitted bodice flaring into voluminous kalis, illuminated by shimmering tonal sequins and resham needlework.',
      primaryColor: 'Rose Pink',
      secondaryColors: ['Blush Pink', 'Ivory'],
      isNewArrival: true,
      isTrending: true,
      isFeatured: true,
      soldCount: 8,
      imageUrls: [
        'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=900&h=1200&q=85',
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['wedding', 'party', 'reception'],
      festivals: ['eid', 'wedding-season'],
    },
    {
      name: 'Mint Green Sharara Set',
      slug: 'mint-green-sharara-set',
      sku: 'MC-KUR-003',
      categorySlug: 'kurta-sets',
      subSlug: 'kurta-sets-sharara-sets',
      basePrice: 125000,
      fabric: 'Georgette with Silk Lining',
      embroidery: 'Gota Patti and Mirror Detailing',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Refreshing mint green sharara set accented with artisanal gota patti and mirror work.',
      description: 'A breathable yet glamorous 3-piece sharara set featuring a peplum-cut short kurta, tiered flared sharara trousers, and a lightweight dupatta finished with handcrafted tassels.',
      primaryColor: 'Mint Green',
      secondaryColors: ['Ivory', 'Champagne Gold'],
      isNewArrival: true,
      isTrending: false,
      isFeatured: true,
      soldCount: 19,
      imageUrls: [
        'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['festive', 'party'],
      festivals: ['navratri', 'eid'],
    },
    {
      name: 'Royal Blue Gown',
      slug: 'royal-blue-gown',
      sku: 'MC-GWN-004',
      categorySlug: 'gowns',
      subSlug: 'gowns-cocktail-gowns',
      basePrice: 155000,
      fabric: 'Velvet and Satin Silk',
      embroidery: 'Swarovski Crystal and Cutdana Work',
      careInstructions: 'Professional dry clean only.',
      shortDescription: 'Stately royal blue structured couture gown with off-shoulder crystal detailing.',
      description: 'Command the ballroom in this midnight royal velvet gown. Cut with an architectural corset, flowing A-line silhouette, and hand-embellished crystal constellations.',
      primaryColor: 'Royal Blue',
      secondaryColors: ['Navy Blue'],
      isNewArrival: true,
      isTrending: true,
      isFeatured: true,
      soldCount: 5,
      imageUrls: [
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['reception', 'party'],
      festivals: ['wedding-season'],
    },
    {
      name: 'Navy Chiffon Sharara Set',
      slug: 'navy-chiffon-sharara-set',
      sku: 'MC-KUR-005',
      categorySlug: 'kurta-sets',
      subSlug: 'kurta-sets-sharara-sets',
      basePrice: 125000,
      fabric: 'Premium Chiffon and Crepe',
      embroidery: 'Hand Embroidery with Sequins',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Navy chiffon kurta with tiered sharara and matching stole with playful tassels.',
      description: 'As featured in our premier campaign: a chic navy blue sleeveless tunic with silver sequin drops, paired with billowing tiered chiffon sharara pants and an embroidered dupatta.',
      primaryColor: 'Navy Blue',
      secondaryColors: ['Royal Blue'],
      isNewArrival: false,
      isTrending: true,
      isFeatured: true,
      soldCount: 22,
      imageUrls: [
        'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['party', 'reception'],
      festivals: ['diwali', 'eid'],
    },
    {
      name: 'Ivory Gold Straight-Cut Set',
      slug: 'ivory-gold-straight-cut-set',
      sku: 'MC-KUR-006',
      categorySlug: 'kurta-sets',
      subSlug: 'kurta-sets-straight-cut',
      basePrice: 135000,
      fabric: 'Chanderi Silk',
      embroidery: 'Marodi and Tilla Embroidery',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Classic straight-cut kurta paired with silk trousers and an embellished organza veil.',
      description: 'Sophistication redefined in muted ivory Chanderi silk. Adorned with geometric golden tilla borders and pearl button accents.',
      primaryColor: 'Ivory',
      secondaryColors: ['Champagne Gold'],
      isNewArrival: false,
      isTrending: true,
      isFeatured: false,
      soldCount: 11,
      imageUrls: [
        'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['festive', 'wedding'],
      festivals: ['diwali'],
    },
    {
      name: 'Salmon Pink Kurta Set',
      slug: 'salmon-pink-kurta-set',
      sku: 'MC-KUR-007',
      categorySlug: 'kurta-sets',
      subSlug: 'kurta-sets-anarkali',
      basePrice: 135000,
      fabric: 'Mulmul Silk',
      embroidery: 'Chikankari with Mukaish Work',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Delicate salmon pink flared kurta with authentic Lucknowi chikankari and mukaish highlights.',
      description: 'Intricate floral jaal hand-embroidered by master artisans, topped with subtle metallic mukaish dots that catch the light with graceful charm.',
      primaryColor: 'Salmon Pink',
      secondaryColors: ['Rose Pink', 'Blush Pink'],
      isNewArrival: false,
      isTrending: true,
      isFeatured: false,
      soldCount: 15,
      imageUrls: [
        'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['casual', 'festive'],
      festivals: ['navratri', 'eid'],
    },
    {
      name: 'Brown Chiffon Set',
      slug: 'brown-chiffon-set',
      sku: 'MC-KUR-008',
      categorySlug: 'kurta-sets',
      subSlug: 'kurta-sets-sharara-sets',
      basePrice: 125000,
      fabric: 'Pure Georgette and Chiffon',
      embroidery: 'Antique Bronze Dabka and Cutwork',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Rich earthy brown festive ensemble featuring antique bronze dabka motifs.',
      description: 'Understated luxury in warm earthen tones. Flowing silhouette accompanied by flared culottes and a sheer cutwork dupatta.',
      primaryColor: 'Brown',
      secondaryColors: ['Champagne Gold'],
      isNewArrival: false,
      isTrending: true,
      isFeatured: false,
      soldCount: 9,
      imageUrls: [
        'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['festive', 'party'],
      festivals: ['diwali'],
    },
    {
      name: 'Plum Embroidered Set',
      slug: 'plum-embroidered-set',
      sku: 'MC-KUR-009',
      categorySlug: 'kurta-sets',
      subSlug: 'kurta-sets-anarkali',
      basePrice: 145000,
      fabric: 'Raw Silk and Net',
      embroidery: 'Zardozi and Pota Work',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Opulent plum jewel-toned flared set with rich metallic zardozi adornment.',
      description: 'A grand wedding-guest favorite. Jewel-toned plum base drenched in golden zardozi embroidery across the neckline, hem, and cuffs.',
      primaryColor: 'Plum',
      secondaryColors: ['Wine', 'Burgundy'],
      isNewArrival: false,
      isTrending: true,
      isFeatured: false,
      soldCount: 17,
      imageUrls: [
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['wedding', 'reception'],
      festivals: ['wedding-season', 'diwali'],
    },
    {
      name: 'Yellow Festive Set',
      slug: 'yellow-festive-set',
      sku: 'MC-KUR-010',
      categorySlug: 'kurta-sets',
      subSlug: 'kurta-sets-straight-cut',
      basePrice: 120000,
      fabric: 'Chanderi and Organza',
      embroidery: 'Mirror Work and Thread Embroidery',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Vibrant mustard yellow ensemble crafted for Haldi rituals and joyous day celebrations.',
      description: 'Luminous mustard tones crafted in lightweight breathable silk, decorated with authentic Rajasthani mirror borders and floral threadwork.',
      primaryColor: 'Mustard Yellow',
      secondaryColors: ['Ivory'],
      isNewArrival: false,
      isTrending: true,
      isFeatured: false,
      soldCount: 28,
      imageUrls: [
        'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['festive', 'wedding'],
      festivals: ['navratri', 'diwali'],
    },
    {
      name: 'The Royal Velvet Lehenga',
      slug: 'the-royal-velvet-lehenga',
      sku: 'MC-LEH-011',
      categorySlug: 'lehengas',
      subSlug: 'lehengas-velvet-lehengas',
      basePrice: 145000,
      fabric: 'Micro Velvet with Dual Dupatta',
      embroidery: 'Handcrafted Zari, Dabka and Kashmiri Tilla Work',
      careInstructions: 'Dry clean only. Steam press on reverse.',
      shortDescription: 'Regal micro velvet lehenga with dual dupattas for the classic heritage bride.',
      description: 'Heavy micro-velvet kalis studded with grand royal motifs, paired with a fitted blouse and twin dupattas (one heavy velvet shawl and one sheer organza head veil).',
      primaryColor: 'Burgundy',
      secondaryColors: ['Wine', 'Champagne Gold'],
      isNewArrival: true,
      isTrending: true,
      isFeatured: true,
      soldCount: 30,
      imageUrls: [
        'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['bridal', 'wedding'],
      festivals: ['wedding-season'],
    },
    {
      name: 'Kanjeevaram Pure Silk Saree',
      slug: 'kanjeevaram-pure-silk-saree',
      sku: 'MC-SAR-012',
      categorySlug: 'sarees',
      subSlug: 'sarees-silk-sarees',
      basePrice: 95000,
      fabric: 'Pure Mulberry Silk with Pure Silver Zari',
      embroidery: 'Handwoven Korvai Weave',
      careInstructions: 'Dry clean only. Air out every 6 months.',
      shortDescription: 'Authentic heirloom handwoven Kanjeevaram silk saree with grand temple pallu.',
      description: 'A genuine heirloom crafted by master weavers over 45 days. Woven in deep crimson silk with pure silver zari washed in 24k gold polish.',
      primaryColor: 'Wine',
      secondaryColors: ['Champagne Gold', 'Mustard Yellow'],
      isNewArrival: true,
      isTrending: false,
      isFeatured: true,
      soldCount: 16,
      imageUrls: [
        'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['wedding', 'bridal'],
      festivals: ['diwali', 'wedding-season'],
    },
    {
      name: 'Organza Floral Hand-Painted Saree',
      slug: 'organza-floral-hand-painted-saree',
      sku: 'MC-SAR-013',
      categorySlug: 'sarees',
      subSlug: 'sarees-organza-sarees',
      basePrice: 65000,
      fabric: 'Pure Silk Organza',
      embroidery: 'Hand Painted Botanicals with Mukaish and Gotta Kinari',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Featherlight pastel organza saree featuring hand-painted French blooms.',
      description: 'Airy and romantic, this pastel organza saree is hand-painted by artists and framed with delicate gotta kinari edging.',
      primaryColor: 'Blush Pink',
      secondaryColors: ['Mint Green', 'Ivory'],
      isNewArrival: true,
      isTrending: true,
      isFeatured: false,
      soldCount: 25,
      imageUrls: [
        'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['party', 'festive'],
      festivals: ['eid'],
    },
    {
      name: 'Emerald Velvet Reception Gown',
      slug: 'emerald-velvet-reception-gown',
      sku: 'MC-GWN-014',
      categorySlug: 'gowns',
      subSlug: 'gowns-cocktail-gowns',
      basePrice: 138000,
      fabric: 'Italian Velvet and Chantilly Lace',
      embroidery: 'Emerald Cut Crystals & Metallic Bugle Beads',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Deep emerald velvet silhouette with dramatic trail and sheer lace back.',
      description: 'Sophisticated glamour for the cocktail reception. Sculpted mermaid fit with hand-applied crystals that shimmer beneath evening chandeliers.',
      primaryColor: 'Emerald Green',
      secondaryColors: ['Navy Blue'],
      isNewArrival: false,
      isTrending: true,
      isFeatured: true,
      soldCount: 8,
      imageUrls: [
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['reception', 'party'],
      festivals: ['wedding-season'],
    },
    {
      name: 'Heritage Crimson Bridal Lehenga',
      slug: 'heritage-crimson-bridal-lehenga',
      sku: 'MC-LEH-015',
      categorySlug: 'bridal',
      subSlug: 'bridal-trousseau-essentials',
      basePrice: 195000,
      fabric: 'Vintage Brocade & Silk Velvet',
      embroidery: 'Antique Marodi, Zardozi, and Real Pearl Motifs',
      careInstructions: 'Specialist Dry Clean Only. Preserved in cedar chest.',
      shortDescription: 'The crowning jewel of Muskan Collection: a traditional crimson bridal trousseau.',
      description: 'Woven for brides who treasure legacy. Rich crimson velvet panels interwoven with golden brocade, bearing peacock and lotus motifs.',
      primaryColor: 'Burgundy',
      secondaryColors: ['Champagne Gold'],
      isNewArrival: false,
      isTrending: true,
      isFeatured: true,
      soldCount: 35,
      imageUrls: [
        'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['bridal', 'wedding'],
      festivals: ['wedding-season'],
    },
    {
      name: 'Chic Co-ord Silk Cape Set',
      slug: 'chic-co-ord-silk-cape-set',
      sku: 'MC-WES-016',
      categorySlug: 'western-wear',
      subSlug: 'western-wear-co-ord-sets',
      basePrice: 78000,
      fabric: 'Crepe Silk and Net',
      embroidery: 'Cutdana and Sequin Handwork',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Contemporary silk bustier and flared trousers with an embroidered floor cape.',
      description: 'Modern silhouettes meeting boutique craftsmanship. Tailored high-waisted silk trousers, structured bustier, and dramatic sheer cape.',
      primaryColor: 'Champagne Gold',
      secondaryColors: ['Ivory', 'Rose Pink'],
      isNewArrival: true,
      isTrending: false,
      isFeatured: false,
      soldCount: 12,
      imageUrls: [
        'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['party', 'reception'],
      festivals: ['wedding-season'],
    },
    {
      name: 'Banarasi Brocade Straight Suit',
      slug: 'banarasi-brocade-straight-suit',
      sku: 'MC-SUI-017',
      categorySlug: 'suits',
      subSlug: 'suits-pant-suits',
      basePrice: 85000,
      fabric: 'Pure Katan Silk Brocade',
      embroidery: 'Handwoven Gold Zari',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Rich Banarasi brocade long tunic with straight silk pants and organza stole.',
      description: 'Timeless straight-fit silhouette crafted in authentic Varanasi brocade, paired with tailored straight-cut pants and a hand-tasselled dupatta.',
      primaryColor: 'Wine',
      secondaryColors: ['Champagne Gold', 'Mustard Yellow'],
      isNewArrival: false,
      isTrending: false,
      isFeatured: false,
      soldCount: 7,
      imageUrls: [
        'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['festive', 'wedding'],
      festivals: ['diwali'],
    },
    {
      name: 'Powder Blue Pearl Gown',
      slug: 'powder-blue-pearl-gown',
      sku: 'MC-GWN-018',
      categorySlug: 'gowns',
      subSlug: 'gowns-bridal-gowns',
      basePrice: 165000,
      fabric: 'Italian Tulle and Silk Organza',
      embroidery: 'Intricate Hand-Strung Pearls and Crystal Leaves',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Fairytale powder blue ballroom gown draped in cascading pearl drops.',
      description: 'A vision of fairy-tale romance. Multiple layers of delicate powder blue tulle accented with thousands of micro-pearls and crystal vines.',
      primaryColor: 'Royal Blue',
      secondaryColors: ['Ivory'],
      isNewArrival: true,
      isTrending: true,
      isFeatured: false,
      soldCount: 11,
      imageUrls: [
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['reception', 'party'],
      festivals: ['wedding-season'],
    },
    {
      name: 'Classic Golden Zari Silk Saree',
      slug: 'classic-golden-zari-silk-saree',
      sku: 'MC-SAR-019',
      categorySlug: 'sarees',
      subSlug: 'sarees-silk-sarees',
      basePrice: 110000,
      fabric: 'Pure Tissue Silk',
      embroidery: 'All-over Jaal Gold Weaving',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Golden tissue silk saree with traditional Paisley and floral jaal weave.',
      description: 'Lustrous champagne gold tissue saree that reflects warmth and grandeur. Perfect for mothers of the bride and grand hosts.',
      primaryColor: 'Champagne Gold',
      secondaryColors: ['Ivory'],
      isNewArrival: false,
      isTrending: true,
      isFeatured: true,
      soldCount: 29,
      imageUrls: [
        'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['wedding', 'festive'],
      festivals: ['diwali', 'wedding-season'],
    },
    {
      name: 'Blush Floral Organza Lehenga',
      slug: 'blush-floral-organza-lehenga',
      sku: 'MC-LEH-020',
      categorySlug: 'lehengas',
      subSlug: 'lehengas-floral-lehengas',
      basePrice: 125000,
      fabric: 'Silk Organza with Crepe Lining',
      embroidery: '3D Organza Petals and Crystal Dewdrops',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Modern lightweight bridal lehenga featuring dimensional floral embroidery on blush organza.',
      description: 'Designed for destination weddings and day pheras. Incredibly lightweight with a 360-degree twirl factor and handcrafted 3D floral petals.',
      primaryColor: 'Blush Pink',
      secondaryColors: ['Rose Pink', 'Ivory'],
      isNewArrival: true,
      isTrending: false,
      isFeatured: false,
      soldCount: 18,
      imageUrls: [
        'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['wedding', 'festive'],
      festivals: ['wedding-season'],
    },
    {
      name: 'Mustard Georgette Anarkali Suit',
      slug: 'mustard-georgette-anarkali-suit',
      sku: 'MC-SUI-021',
      categorySlug: 'suits',
      subSlug: 'suits-palazzo-suits',
      basePrice: 92000,
      fabric: 'Pure Viscose Georgette',
      embroidery: 'Gota Patti and Mirror Border',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Twirl-ready yellow anarkali suit set with wide-leg palazzo pants.',
      description: 'Crafted in soft fluid georgette, accented with authentic gotta patti embellishments along the neck and ghera.',
      primaryColor: 'Mustard Yellow',
      secondaryColors: ['Champagne Gold'],
      isNewArrival: false,
      isTrending: false,
      isFeatured: false,
      soldCount: 14,
      imageUrls: [
        'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['festive', 'casual'],
      festivals: ['navratri', 'diwali'],
    },
    {
      name: 'Midnight Sequin Cocktail Saree',
      slug: 'midnight-sequin-cocktail-saree',
      sku: 'MC-SAR-022',
      categorySlug: 'sarees',
      subSlug: 'sarees-embroidered-sarees',
      basePrice: 78000,
      fabric: 'Georgette with Micro Sequins',
      embroidery: 'Ombre Sequin Embellishment',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Dazzling midnight navy georgette saree blanketed in shimmering micro-sequins.',
      description: 'The ultimate party saree. Drapes effortlessly without stiffness, catching club and banquet lights with subtle ombre brilliance.',
      primaryColor: 'Navy Blue',
      secondaryColors: ['Royal Blue'],
      isNewArrival: false,
      isTrending: true,
      isFeatured: false,
      soldCount: 31,
      imageUrls: [
        'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['party', 'reception'],
      festivals: ['wedding-season'],
    },
    {
      name: 'Rani Pink Gota Sharara Set',
      slug: 'rani-pink-gota-sharara-set',
      sku: 'MC-KUR-023',
      categorySlug: 'kurta-sets',
      subSlug: 'kurta-sets-sharara-sets',
      basePrice: 118000,
      fabric: 'Chanderi Silk',
      embroidery: 'Handmade Jaipuri Gota Patti',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Celebratory rani pink sharara set drenched in authentic Jaipur gota artistry.',
      description: 'Radiant rani pink celebration outfit featuring a keyhole back, voluminous flared sharara, and a golden border organza dupatta.',
      primaryColor: 'Rose Pink',
      secondaryColors: ['Champagne Gold'],
      isNewArrival: false,
      isTrending: true,
      isFeatured: false,
      soldCount: 27,
      imageUrls: [
        'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['festive', 'wedding'],
      festivals: ['navratri', 'diwali'],
    },
    {
      name: 'Burgundy Velvet Winter Kurta Set',
      slug: 'burgundy-velvet-winter-kurta-set',
      sku: 'MC-KUR-024',
      categorySlug: 'kurta-sets',
      subSlug: 'kurta-sets-straight-cut',
      basePrice: 110000,
      fabric: 'Micro Velvet with Silk Pants',
      embroidery: 'Antique Marodi and Tilla Collar',
      careInstructions: 'Dry clean only.',
      shortDescription: 'Plush velvet winter kurta set paired with tailored silk pants and a tissue dupatta.',
      description: 'Lush burgundy velvet offering warmth and couture luxury for winter weddings. Accented with antique marodi collar detailing.',
      primaryColor: 'Burgundy',
      secondaryColors: ['Wine'],
      isNewArrival: false,
      isTrending: false,
      isFeatured: false,
      soldCount: 16,
      imageUrls: [
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=900&h=1200&q=85',
      ],
      occasions: ['wedding', 'festive'],
      festivals: ['wedding-season'],
    },
  ];

  for (const item of productsList) {
    const category = categories[item.categorySlug];
    const subcategory = item.subSlug ? subcategories[item.subSlug] : null;

    const product = await prisma.product.upsert({
      where: { slug: item.slug },
      update: {
        name: item.name,
        sku: item.sku,
        categoryId: category.id,
        subcategoryId: subcategory ? subcategory.id : null,
        basePrice: item.basePrice,
        fabric: item.fabric,
        embroidery: item.embroidery,
        careInstructions: item.careInstructions,
        shortDescription: item.shortDescription,
        description: item.description,
        status: ProductStatus.PUBLISHED,
        isNewArrival: item.isNewArrival,
        isTrending: item.isTrending,
        isFeatured: item.isFeatured,
        soldCount: item.soldCount,
        tags: [item.categorySlug, 'ethnic', 'designer', 'boutique', 'couture'],
      },
      create: {
        name: item.name,
        slug: item.slug,
        sku: item.sku,
        categoryId: category.id,
        subcategoryId: subcategory ? subcategory.id : null,
        basePrice: item.basePrice,
        fabric: item.fabric,
        embroidery: item.embroidery,
        careInstructions: item.careInstructions,
        shortDescription: item.shortDescription,
        description: item.description,
        status: ProductStatus.PUBLISHED,
        isNewArrival: item.isNewArrival,
        isTrending: item.isTrending,
        isFeatured: item.isFeatured,
        soldCount: item.soldCount,
        tags: [item.categorySlug, 'ethnic', 'designer', 'boutique', 'couture'],
      },
    });

    // Images
    for (let i = 0; i < item.imageUrls.length; i++) {
      const primaryCol = colors[item.primaryColor];
      await prisma.productImage.create({
        data: {
          productId: product.id,
          url: item.imageUrls[i],
          altText: `${item.name} image ${i + 1}`,
          displayOrder: i + 1,
          isPrimary: i === 0,
          colorId: primaryCol ? primaryCol.id : null,
        },
      });
    }

    // Variants (across sizes and colors)
    const activeColorNames = [item.primaryColor, ...(item.secondaryColors || [])];
    const sizeKeys = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

    for (const colorName of activeColorNames) {
      const colorRecord = colors[colorName];
      if (!colorRecord) continue;

      for (const sizeName of sizeKeys) {
        const sizeRecord = sizes[sizeName];
        if (!sizeRecord) continue;

        const variantSku = `${product.sku}-${colorName.substring(0, 3).toUpperCase()}-${sizeName}`;
        // Set realistic stocks: medium stock for common sizes, low stock for XL/XXL
        const stockQty = sizeName === 'M' || sizeName === 'L' ? 8 : sizeName === 'S' ? 5 : 2;

        await prisma.productVariant.upsert({
          where: { sku: variantSku },
          update: { stock: stockQty },
          create: {
            productId: product.id,
            colorId: colorRecord.id,
            sizeId: sizeRecord.id,
            sku: variantSku,
            stock: stockQty,
          },
        });
      }
    }

    // Occasion links
    if (item.occasions) {
      for (const occSlug of item.occasions) {
        const occRecord = occasions[occSlug];
        if (occRecord) {
          await prisma.productOccasion.upsert({
            where: { productId_occasionId: { productId: product.id, occasionId: occRecord.id } },
            update: {},
            create: { productId: product.id, occasionId: occRecord.id },
          });
        }
      }
    }

    // Festival links
    if (item.festivals) {
      for (const festSlug of item.festivals) {
        const festRecord = festivals[festSlug];
        if (festRecord) {
          await prisma.productFestival.upsert({
            where: { productId_festivalId: { productId: product.id, festivalId: festRecord.id } },
            update: {},
            create: { productId: product.id, festivalId: festRecord.id },
          });
        }
      }
    }
  }
  console.log(`[Seed] ${productsList.length} Products with images, variants, and tags created.`);

  // 10. Showcase Videos
  const showcaseVideos = [
    {
      title: 'Heritage Couture Masterpieces 2026',
      description: 'Behind the scenes: the making of handcrafted zardozi kalis at our atelier.',
      videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
      thumbnailUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80',
      displayOrder: 1,
    },
    {
      title: 'The Royal Velvet Bridal Edit',
      description: 'Drape in majesty with our signature crimson and wine bridal silhouettes.',
      videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
      thumbnailUrl: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=800&q=80',
      displayOrder: 2,
    },
    {
      title: 'Organza & Mirrorwork Twirl Showcase',
      description: 'Fluid pastels and 360-degree flares in action for daytime festivities.',
      videoUrl: 'https://www.w3schools.com/html/mov_bbb.mp4',
      thumbnailUrl: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=800&q=80',
      displayOrder: 3,
    },
  ];

  for (const v of showcaseVideos) {
    await prisma.video.create({
      data: {
        title: v.title,
        description: v.description,
        videoUrl: v.videoUrl,
        thumbnailUrl: v.thumbnailUrl,
        displayOrder: v.displayOrder,
        isActive: true,
      },
    });
  }
  console.log('[Seed] 3 Showcase videos created.');

  // 11. Coupons
  await prisma.coupon.upsert({
    where: { code: 'WELCOME10' },
    update: {
      description: '10% off on your first luxury order (up to ₹15,000)',
      discountType: DiscountType.PERCENT,
      discountValue: 10,
      minOrderAmount: 20000,
      maxDiscountAmount: 15000,
      usageLimit: 500,
      perCustomerLimit: 1,
      isActive: true,
    },
    create: {
      code: 'WELCOME10',
      description: '10% off on your first luxury order (up to ₹15,000)',
      discountType: DiscountType.PERCENT,
      discountValue: 10,
      minOrderAmount: 20000,
      maxDiscountAmount: 15000,
      usageLimit: 500,
      perCustomerLimit: 1,
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { code: 'FESTIVE500' },
    update: {
      description: 'Flat ₹5,000 off on festive orders above ₹50,000',
      discountType: DiscountType.FIXED,
      discountValue: 5000,
      minOrderAmount: 50000,
      usageLimit: 200,
      perCustomerLimit: 2,
      isActive: true,
    },
    create: {
      code: 'FESTIVE500',
      description: 'Flat ₹5,000 off on festive orders above ₹50,000',
      discountType: DiscountType.FIXED,
      discountValue: 5000,
      minOrderAmount: 50000,
      usageLimit: 200,
      perCustomerLimit: 2,
      isActive: true,
    },
  });
  console.log('[Seed] Coupons WELCOME10 and FESTIVE500 created.');

  // 12. Sample Customer & Initial Orders (for Dashboard data)
  const customer = await prisma.customer.upsert({
    where: { phone: '9876543210' },
    update: { name: 'Ananya Sharma', city: 'Mumbai', state: 'Maharashtra', pincode: '400050' },
    create: {
      name: 'Ananya Sharma',
      phone: '9876543210',
      email: 'ananya.sharma@example.com',
      address: 'Apt 4B, Sea Green Mansions, Bandra West',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400050',
    },
  });

  const sampleOrder1 = await prisma.order.upsert({
    where: { orderNumber: 'MC-2026-000101' },
    update: {},
    create: {
      orderNumber: 'MC-2026-000101',
      customerId: customer.id,
      customerName: 'Ananya Sharma',
      customerPhone: '9876543210',
      customerEmail: 'ananya.sharma@example.com',
      shippingAddress: 'Apt 4B, Sea Green Mansions, Bandra West',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400050',
      subtotal: 145000,
      discountAmount: 14500,
      deliveryCharge: 0,
      total: 130500,
      couponCode: 'WELCOME10',
      status: OrderStatus.CONFIRMED,
      internalNotes: 'Customer requested matching potli bag. Confirmed via phone.',
      courier: 'BlueDart Express',
      trackingNumber: 'BD982736412IN',
      items: {
        create: [
          {
            productName: 'Ivory Embroidered Lehenga',
            productSku: 'MC-LEH-001',
            colorName: 'Ivory',
            sizeName: 'M',
            productImage: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=900&h=1200&q=85',
            unitPrice: 145000,
            quantity: 1,
            subtotal: 145000,
          },
        ],
      },
      statusHistory: {
        create: [
          { status: OrderStatus.NEW, notes: 'Order placed by customer via guest checkout.' },
          { status: OrderStatus.CONFIRMED, notes: 'Order confirmed with customer over telephone call.', adminId: admin.id },
        ],
      },
    },
  });

  const sampleOrder2 = await prisma.order.upsert({
    where: { orderNumber: 'MC-2026-000102' },
    update: {},
    create: {
      orderNumber: 'MC-2026-000102',
      customerId: customer.id,
      customerName: 'Kavita Patel',
      customerPhone: '9811122233',
      customerEmail: 'kavita.patel@example.com',
      shippingAddress: '15 Lotus Bungalows, Satellite',
      city: 'Ahmedabad',
      state: 'Gujarat',
      pincode: '380015',
      subtotal: 135000,
      discountAmount: 0,
      deliveryCharge: 0,
      total: 135000,
      status: OrderStatus.NEW,
      internalNotes: 'Pending phone confirmation.',
      items: {
        create: [
          {
            productName: 'Rose Pink Couture Set',
            productSku: 'MC-KUR-002',
            colorName: 'Rose Pink',
            sizeName: 'L',
            productImage: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=900&h=1200&q=85',
            unitPrice: 135000,
            quantity: 1,
            subtotal: 135000,
          },
        ],
      },
      statusHistory: {
        create: [
          { status: OrderStatus.NEW, notes: 'Order placed online. Awaiting telephone confirmation.' },
        ],
      },
    },
  });
  console.log(`[Seed] 2 Sample orders created (${sampleOrder1.orderNumber}, ${sampleOrder2.orderNumber}).`);

  // 13. Sample Enquiries
  await prisma.enquiry.create({
    data: {
      name: 'Rhea Kapoor',
      phone: '9899887766',
      email: 'rhea.k@example.com',
      message: 'Looking for custom blouse stitching and neckline customization on the Ivory Embroidered Lehenga for my wedding.',
      status: EnquiryStatus.PENDING,
      internalNotes: 'Requires callback with boutique master tailor.',
    },
  });

  console.log('[Seed] Database seeding completed successfully for MUSKAN COLLECTION!');
}

main()
  .catch((e) => {
    console.error('[Seed Error]:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
