// Shop signs: every name is invented. The artwork is printed to assets/tex/signs.webp by tools/facade/signs.mjs, in this order.
// kind says what the shop sells, which decides the room behind the shopfront
export const KIND = { kopitiam: 0, runcit: 1, besi: 2, kain: 3, ubat: 4, emas: 5, gunting: 6, letrik: 7, makan: 8, motor: 9 };
// name, second script, small print, kind, style (see the tool), lit from inside at night
export const SIGNS = [
  ['NASI KANDAR WAK DIN', 'நாசி கண்டார்', 'Kari kepala ikan · Buka 24 jam', 'makan', 1, 1],
  ['TAUGE AYAM AH LEK', '芽菜鸡', 'Kuetiau sup asli', 'makan', 0, 1],
  ['BENGKEL MOTOR ABANG LAN', '', 'Tayar · Bateri · Minyak hitam', 'motor', 5, 0],
  ['KEDAI KAIN MELATI', '布庄', 'Batik · Kain pasang · Langsir', 'kain', 2, 0],
  ['DOBI BERSERI', '洗衣店', 'Cuci kering · Siap sehari', 'gunting', 6, 1],
  ['GUNTING RAMBUT SEGAK', 'முடி திருத்தகம்', 'Dewasa RM12 · Kanak-kanak RM8', 'gunting', 3, 0],
  ['KEDAI BUKU BAKTI', '书局', 'Alat tulis · Buku sekolah · Fotostat', 'letrik', 4, 0],
  ['ROTI CANAI SUBUH', '', 'Roti canai · Teh tarik · Tosai', 'makan', 5, 1],
  ['BISKUT KAMPAR ROAD', '饼家', 'Biskut kelapa · Kacang · Buah tangan', 'runcit', 0, 0],
  ['TELEFON & AKSESORI', '手机', 'Baiki skrin · Tambah nilai', 'letrik', 6, 1],
  ['KEDAI BASIKAL LAJU', '脚车店', 'Jual · Beli · Baiki', 'motor', 3, 0],
  ['PUSAT ELEKTRIK TERANG', '电器中心', 'Kipas · Lampu · Pendawaian', 'letrik', 1, 1],
  ['KEDAI KOPI PUTIH LAMA', '白咖啡茶室', 'Sejak 1937', 'kopitiam', 2, 0],
  ['STUDIO GAMBAR KENANGAN', '照相馆', 'Gambar pasport · Perkahwinan', 'letrik', 4, 0],
  ['PERABOT JATI INDAH', '家私', 'Katil · Almari · Tilam', 'kain', 3, 0],
  ['KEDAI UBAT TERATAI', '药材店', 'Herba · Tonik · Sinseh', 'ubat', 2, 0],
  ['CENDOL PAK SU', '', 'Cendol pulut · Rojak · ABC', 'makan', 1, 1],
  ['HARDWARE KUKUH', '五金', 'Cat · Paip · Paku · Simen', 'besi', 3, 0],
  ['KEDAI KASUT TAPAK', '鞋店', 'Kasut sekolah · Selipar', 'kain', 6, 1],
  ['RESTORAN DAUN KARI', 'உணவகம்', 'Nasi daun pisang', 'makan', 5, 1],
  ['KLINIK GIGI SENYUM', '牙医', 'Tampal · Cabut · Cuci', 'ubat', 6, 1],
  ['KEDAI RUNCIT SRI KINTA', 'மளிகை கடை', 'Rempah · Beras · Tepung', 'runcit', 1, 0],
  ['TUKANG JAHIT KEMAS', '裁缝', 'Baju Melayu · Kebaya · Suit', 'kain', 4, 0],
  ['KEDAI CAT PELITA', '油漆', 'Cat rumah · Alat pertukangan', 'besi', 6, 0],
  ['DIM SUM PAGI RIA', '点心茶楼', 'Buka 6 pagi', 'kopitiam', 0, 1],
  ['KEDAI BUNGA KASTURI', 'பூக்கடை', 'Kalungan · Jambangan', 'runcit', 5, 0],
  ['RUMAH SEWA ABANG LONG', '', 'Bilik bulanan · Tanya di atas', 'kopitiam', 4, 0],
  ['KOPITIAM SERI PELANGI', '彩虹茶室', 'Kopi · Roti bakar · Telur separuh masak', 'kopitiam', 0, 1],
  ['BUTIK MELATI', '', 'Baju · Kasut · Beg', 'kain', 7, 1],
  ['KEDAI SENAPANG RIMBA', '猎枪店', 'Berlesen sahaja', 'besi', 2, 0],
  ['BENGKEL ABANG LAN', '', 'Kereta · Motor · Cat semburan', 'motor', 5, 1],
  ['KEDAI RUNCIT PAK MAT', '杂货店', 'Beras · Gula · Gas · Air sejuk', 'runcit', 1, 1],
  ['KEDAI EMAS DELIMA', '金庄', 'Emas 916 · Tukar beli', 'emas', 7, 1],
  ['PAJAK GADAI MAJU', '当', 'Simpan selamat · Bayaran tunai', 'emas', 0, 1],
  ['KEDAI JAM WAKTU', '钟表', 'Jam tangan · Tukar bateri', 'emas', 2, 1],
  ['FARMASI SIHAT SELALU', '药房', 'Ubat · Vitamin · Susu bayi', 'ubat', 6, 1],
];
// tall signs that hang over the pavement, turned on their side on the sheet
export const TALL = ['茶室', '药房', '金庄', '五金', '酒店', '理发', 'HOTEL', 'KLINIK', 'KOPI', 'உணவகம்', 'EMAS', 'FOTO'];
export const DATES = ['1908', '1914', '1922', '1926', '1931', '1934', '1937', '1952'];
export const ROWS = SIGNS.length / 2 + TALL.length / 4 + 1; // rows of 128 px on a 2048 px wide sheet: names two to a row, tall signs four, then dates and small bills
