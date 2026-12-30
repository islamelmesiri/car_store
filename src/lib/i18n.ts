import type { Lang } from "@/types/store";

// UI translations copied from the original storefront: [English, Arabic]
export const translations = {
  shopAll:["Shop All","كل المنتجات"], cars:["Cars","السيارات"], collections:["Collections","التصنيفات"],
  offers:["Offers","العروض"], about:["About","من نحن"], contact:["Contact","تواصل معنا"], faq:["FAQ","الأسئلة الشائعة"],
  home:["Home","الرئيسية"], search:["Search","بحث"], searchPh:["Search products…","دوّر على منتج…"],
  cart:["Cart","السلة"], yourCart:["Your Cart","سلة التسوق"], addToCart:["Add to Cart","أضف للسلة"],
  buyNow:["Buy Now","اشتري دلوقتي"], soldOut:["Sold Out","نفدت الكمية"], inStock:["In Stock","متوفر"],
  lowStock:["Low Stock — only {n} left","متبقي {n} بس"], outOfStock:["Out of Stock","غير متوفر"],
  added:["Added to cart ✓","اتضاف للسلة ✓"], unavailable:["This product is unavailable","المنتج غير متوفر حالياً"],
  viewAll:["View All","عرض الكل"], allBrands:["All 29 Brands","كل الـ29 ماركة"],
  filters:["Filters","الفلاتر"], clearFilters:["Clear Filters","مسح الفلاتر"],
  carBrand:["Car Brand","ماركة السيارة"], collection:["Collection","التصنيف"],
  availability:["Availability & Price","التوفر والسعر"], inStockOnly:["In Stock only","المتوفر بس"],
  maxPrice:["Max price","أقصى سعر"], products:["products","منتج"], product:["product","منتج"],
  sortFeatured:["Sort: Featured","الترتيب: المميز"], sortLow:["Price: Low to High","السعر: من الأقل"],
  sortHigh:["Price: High to Low","السعر: من الأعلى"], sortName:["Name A–Z","الاسم أ–ي"],
  sortDiscount:["Biggest Discount","أكبر خصم"],
  noResults:["No matching products","مفيش نتائج مطابقة"],
  noResultsHint:["Try fewer filters or a different search word.","جرّب تقلل الفلاتر أو تدور بكلمة تانية."],
  emptyCart:["Your cart is empty","سلتك فاضية"], emptyCartHint:["You haven't added any product yet.","لسه ماضفتش أي منتج."],
  freeShipDone:["🎉 You got free shipping!","🎉 مبروك! الشحن مجاني لطلبك"],
  freeShipLeft:["Add {x} more for free shipping","ضيف منتجات بـ {x} كمان والشحن يبقى مجاني"],
  subtotal:["Subtotal","المجموع الفرعي"], shipping:["Shipping","الشحن"], free:["Free","مجاني"],
  total:["Total","الإجمالي"], totalCod:["Total (COD)","الإجمالي عند الاستلام"],
  checkout:["Checkout — Cash on Delivery","إتمام الطلب — الدفع عند الاستلام"],
  orderWa:["Order via WhatsApp","اطلب واتساب"], remove:["Remove","حذف"],
  quantity:["Quantity","الكمية"], option:["Option","الاختيار"], specs:["Specifications","المواصفات"],
  compatible:["Compatible Cars","السيارات المتوافقة"], related:["You May Also Like","قد يعجبك أيضاً"],
  recently:["Recently Viewed","شفتها مؤخراً"], helpChoose:["Need help choosing? Ask on WhatsApp","محتاج مساعدة في الاختيار؟ اسأل واتساب"],
  fitTitle:["Find parts for your car","اعرف المناسب لعربيتك"], fitBrand:["Car brand","ماركة السيارة"],
  fitModel:["Model","الموديل"], fitYear:["Year","سنة الصنع"], fitGo:["Show compatible products","عرض المنتجات المتوافقة"],
  fitOk:["✓ Fits your {car}","✓ يناسب عربيتك {car}"], fitNo:["May not fit your {car} — ask us","قد لا يناسب عربيتك {car} — اسألنا"],
  allModels:["All models","كل الموديلات"], anyYear:["Any year","أي سنة"], choose:["Choose","اختر"],
  checkoutTitle:["Complete Your Order","إتمام الطلب"], deliveryData:["Delivery details — Cash on Delivery","بيانات التوصيل — الدفع عند الاستلام"],
  fullName:["Full name","الاسم بالكامل"], phone:["Mobile number","رقم الموبايل"], governorate:["Governorate","المحافظة"],
  address:["Detailed address","العنوان بالتفصيل"], notes:["Notes (optional)","ملاحظات (اختياري)"],
  carInfo:["Your car (optional)","بيانات عربيتك (اختياري)"], orderSummary:["Order Summary","ملخص الطلب"],
  placeOrder:["Place Order","تأكيد الطلب"], copySummary:["Copy order summary","نسخ ملخص الطلب"],
  copied:["Copied ✓","اتنسخ ✓"], codNote:["Cash on Delivery — pay when your order arrives","الدفع عند الاستلام — ادفع لما طلبك يوصلك"],
  errName:["Enter your full name","اكتب اسمك بالكامل"], errPhone:["Enter a valid Egyptian mobile (11 digits starting 01)","اكتب رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01)"],
  errGov:["Choose your governorate","اختر المحافظة"], errAddress:["Enter your detailed address","اكتب العنوان بالتفصيل"],
  checkFields:["Check the highlighted fields","راجع البيانات المظللة بالأحمر"],
  orderReady:["Your order is ready to send","طلبك جاهز للإرسال"],
  orderReadyHint:["We opened WhatsApp with your order details — press Send there so we receive it. We will call you to confirm before shipping.","فتحنالك واتساب ببيانات الطلب — اضغط «إرسال» هناك عشان الطلب يوصلنا، وهنكلمك للتأكيد قبل الشحن."],
  sendWa:["Send order on WhatsApp","إرسال الطلب واتساب"], continueShopping:["Continue Shopping","كمل تسوق"],
  orderNo:["Order number","رقم الطلب"],
  contactTitle:["Contact Us","تواصل معنا"], sendMsg:["Send Message","إرسال الرسالة"],
  fastest:["Fastest way","أسرع طريقة"], chatWa:["Chat on WhatsApp","محادثة واتساب"],
  yourMsg:["Your message","رسالتك"], phoneOrEmail:["Mobile or email","الموبايل أو الإيميل"],
  errContact:["Enter a valid mobile or email","اكتب وسيلة تواصل صحيحة"], errMsg:["Write your message","اكتب رسالتك"],
  waOpened:["We opened WhatsApp with your message — press Send there ✓","فتحنالك واتساب برسالتك، اضغط إرسال هناك ✓"],
  subscribe:["Subscribe","اشترك"], emailPh:["Your email address","بريدك الإلكتروني"],
  subscribed:["Subscribed ✓","تم الاشتراك بنجاح ✓"], badEmail:["Enter a valid email","اكتب إيميل صحيح"],
  stayZone:["Stay in the Zone","خليك في الزون"], newsHint:["Offers and new products for your car, no spam.","عروض ومنتجات جديدة لعربيتك، من غير إزعاج."],
  notFound:["404 — Page Not Found","404 — الصفحة مش موجودة"],
  notFoundHint:["This page does not exist. Head back to the store.","الصفحة دي مش موجودة. ارجع للمتجر وكمل تسوق."],
  backHome:["Back to Home","رجوع للرئيسية"], help:["Help","مساعدة"], popularCars:["Popular Cars","ماركات شائعة"],
  shop:["Shop","المتجر"], policies:["Policies","السياسات"], workingHours:["Working hours","مواعيد العمل"],
  shippingInfo:["Shipping","الشحن"], returns:["Returns","الاسترجاع"], privacy:["Privacy","الخصوصية"],
  terms:["Terms","الشروط"], warranty:["Warranty","الضمان"],
  brandEmpty:["No products for {brand} yet","لسه مفيش منتجات لـ {brand}"],
  brandEmptyHint:["We add products constantly. Browse all products or ask us on WhatsApp.","بنضيف منتجات جديدة باستمرار. شوف كل المنتجات أو كلمنا واتساب."],
  catEmpty:["This collection is empty right now","التصنيف ده فاضي حالياً"],
  offersCount:["{n} products on discount right now","{n} منتج عليهم خصم دلوقتي"],
  aboutTitle:["Engineered for the Drive","مصمم لتجربة قيادة أفضل"],
  prev:["Previous","السابق"], next:["Next","التالي"], close:["Close","إغلاق"],
  applyFilters:["Show results","عرض النتائج"], menu:["Menu","القائمة"],
  admin:["Admin","لوحة التحكم"], followUs:["Follow us","تابعنا"],
  loading:["Loading…","جارٍ التحميل…"], zoom:["Tap image to zoom","اضغط على الصورة للتكبير"],
  favorites:["Favorites","المفضلة"], addFavorite:["Add to favorites","ضيف للمفضلة"],
  removeFavorite:["Remove from favorites","شيل من المفضلة"],
  emptyFavorites:["No favorites yet","لسه مفيش منتجات مفضلة"],
  emptyFavoritesHint:["Tap the heart on any product to save it here.","دوس على القلب في أي منتج عشان تحفظه هنا."],
  quickView:["Quick view","عرض سريع"], loadMore:["Load more","عرض المزيد"],
  subcategory:["Subcategory","التصنيف الفرعي"], allFloorMats:["All floor mats","كل الدواسات الأرضية"], viewProduct:["View full product","شوف المنتج كامل"],
  chooseOption:["Please choose an option first","اختار الاختيار الأول"],
  searchNoResults:["No products match your search","مفيش منتجات مطابقة لبحثك"],
  allResults:["See all results","شوف كل النتائج"],
  universalFit:["Universal fit","يناسب كل السيارات"],
  clearCar:["Clear my car","مسح عربيتي"],
  yourCar:["Showing products for your {car}","بنعرض المنتجات المناسبة لعربيتك {car}"],
  changeCar:["Change car","غيّر العربية"],
  fitForBrand:["Products for {brand}","منتجات {brand}"],
  noFitResults:["No products match this exact car yet","لسه مفيش منتجات مطابقة لعربيتك بالظبط"],
  noFitHint:["Try all models / any year, or ask us on WhatsApp and we will confirm fitment.","جرّب كل الموديلات / أي سنة، أو اسألنا واتساب وهنأكدلك التوافق."],
  confirmFitWa:["Confirm fitment on WhatsApp","أكّد التوافق واتساب"],
};

export type TranslationKey = keyof typeof translations;

export function translate(lang: Lang, key: TranslationKey, vars: Record<string, string | number> = {}): string {
  let value = translations[key][lang === "ar" ? 1 : 0];
  for (const [name, replacement] of Object.entries(vars)) {
    value = value.replace(`{${name}}`, String(replacement));
  }
  return value;
}

/** Read a bilingual field such as nameAr/nameEn, falling back to the plain field. */
export function localized(lang: Lang, obj: Record<string, unknown> | null | undefined, field: string): string {
  if (!obj) return "";
  const value = lang === "ar" ? (obj[`${field}Ar`] ?? obj[field]) : (obj[`${field}En`] ?? obj[field]);
  return value == null ? "" : String(value);
}
