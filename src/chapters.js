// The story: who is in it, what they say, and the steps of every chapter. How each kind of step works is in steps.js.
import { city } from './city.js';
import { SPECS } from './carphysics.js';
import { shop } from './spots.js';
export const COUNT = 15;
// name, which model, colour of the name in subtitles
export const WHO = {
  melati: ['Kak Melati', 'Female_Adult_05', '#ff9ecb'],
  lan: ['Abang Lan', 'Construction_Male_01', '#ffb35c'],
  mimi: ['Mimi', 'Business_Female_01', '#9fd0ff'],
  kavi: ['Kavi', 'Female_Adult_10', '#8ff0b4'],
  seng: ['Uncle Seng', 'Male_Adult_01', '#ffe08a'],
  rimau: ['Bos Rimau', 'Business_Male_02', '#ff7a5c'],
  epul: ['Epul', 'Male_Adult_05', '#d5c8ff'],
  halim: ['Sarjan Halim', 'Police_Male_01', '#a9c4ff'],
  // people met in the street
  victim: ['Mangsa ragut', 'Female_Adult_01', '#fff'],
  rider: ['Penumpang', 'Construction_Male_01', '#fff'],
};
// what passengers shout while you drive
export const BARK = {
  melati: {
    laju: ['Perlahan sikit, aku belum kahwin lagi!', 'Ini jalan, bukan litar!'],
    langgar: ['Aduh! Ayah ajar kau memandu ke merempuh?', 'Tu tiang. Tu memang tiang.'],
    cop: ['Polis pulak. Bagus sangat.'],
    kena: ['Padan muka!'],
  },
  mimi: {
    laju: ['Aku kira, kita sampai awal atau mati awal.', 'Statistik tak sebelahkan kita sekarang.'],
    langgar: ['Tu lapan ratus ringgit. Anggaran kasar.', 'Susut nilai. Teruk.'],
    cop: ['Lampu biru. Bukan untuk raikan kita.'],
    kena: ['Satu dah tolak.', 'Baki berkurang.', 'Tolak satu. Teruskan.'],
  },
  lan: {
    laju: ['Ha, macam tu! Dengar enjin dia menyanyi!', 'Tekan lagi, dia tahan!'],
    langgar: ['Aduh, spring aku!', 'Kau yang cat balik nanti!'],
    cop: ['Alamak, abang polis.'],
    kena: ['Masuk bengkel la tu!', 'Total lost!'],
  },
  kavi: {
    laju: ['Dei, sedap ni!', 'Lagi, macha, lagi!'],
    langgar: ['Aiyo! Brek ada, tau!', 'Kau nampak tak lori tu? Aku nampak.'],
    cop: ['Polis! Jangan tengok, jalan je!'],
    kena: ['Bye-bye, macha!', 'Tidur dulu!'],
  },
};
export const BIKE = () => (SPECS.kapcai ? 'kapcai' : 'bike');
export const LORRY = () => (SPECS.lorry ? 'lorry' : 'van');

// every place is found on the map when the game starts, so the story follows the streets
export const PLACES = () => {
  const spot = (x, z) => {
      const k = city.kerb(x, z);
      return { x: k.px, z: k.pz, k };
    },
    door = (id, d = 5) => {
      const s = shop(id);
      return spot(s.kerb.x + Math.cos(s.yaw) * d, s.kerb.z - Math.sin(s.yaw) * d);
    };
  return {
    spot,
    kerb: (q) => ({ x: q.k.x, z: q.k.z }),
    HOME: door('safe', 9),
    KOPI: door('bar', 6),
    WEAR: door('wear'),
    YARD: door('custom', 7),
    EMAS: door('emas', 8),
    MAT: door('runcit', 5),
    STN: spot(-520, -30),
    BALAI: spot(-190, -130),
    PASAR: spot(330, 120),
    LOT: spot(-150, 180),
    DEPOT: spot(700, -330),
    LAMAN: { x: 80, z: 300 }, // the river bank behind the old market
    PADANG: { x: -120, z: -240 },
    FORE: { x: -518, z: -48 }, // open ground in front of the station
    TEBING: spot(190, 566),
    SOROK: spot(560, -330),
  };
};
export const CHAPTERS = (G) => {
  const P = PLACES(),
    { spot, kerb, HOME, KOPI, WEAR, YARD, MAT, STN, BALAI, PASAR, LOT, DEPOT, LAMAN, PADANG, FORE, TEBING, SOROK } = P,
    under = (m) => ({ t: `Habis dalam ${m} minit`, ok: (S) => S.clock < m * 60 }),
    fit = (n) => ({ t: `Nyawa kau ${n}% ke atas`, ok: () => G.player.hp >= n });
  return [
    // ================= BABAK 1 =================
    {
      name: 'Balik Ipoh',
      at: HOME,
      who: 'melati',
      pay: 1000,
      call: 'Kau dah sampai? Turun bawah sekarang. Jangan mandi dulu.',
      opt: [under(3), fit(60)],
      steps: [
        {
          scene: [
            ['melati', 'Lima tahun tak balik. Beg pun masih beg sama.'],
            ['you', 'Kau kata kecemasan.'],
            ['melati', 'Orang Bos Rimau tengah pecahkan butik aku. Kecemasan la tu.', 'close'],
            ['melati', 'Kau pandu. Aku marah dalam kereta.'],
          ],
        },
        {
          drive: kerb(WEAR),
          text: 'Bawa Kak Melati ke butik',
          pax: ['melati'],
          talk: [
            ['you', 'Berapa kau hutang dia?'],
            ['melati', 'Pinjam lapan ribu. Dah bayar dua puluh. Tinggal tiga puluh.'],
            ['you', 'Itu bukan kira-kira.'],
            ['melati', 'Itu kira-kira Rimau.'],
          ],
        },
        {
          fight: [
            [2.5, 0.5],
            [-3, 1],
            [0.5, 2],
          ],
          fists: 1,
          off: 1,
          stay: ['melati'],
          ...pick(WEAR),
          text: 'Halau samseng dari butik. Klik kiri tumbuk',
        },
        {
          scene: [
            ['rimau', 'Oh, adik Melati dah balik. Ingat KL dah telan kau.', 'low'],
            ['you', 'Kedai ni bukan kau punya.'],
            ['rimau', 'Belum. Hujung bulan, satu jalan ni aku punya. Kopitiam arwah ayah kau sekali.'],
            ['rimau', 'Jaga kakak kau. Aku ni penyayang. Tanya kucing aku.', 'close'],
          ],
          who: 'rimau',
          at: WEAR,
          walk: 1,
        },
        { drive: kerb(YARD), text: 'Pergi jumpa Abang Lan kat bengkel', calm: 1 },
        {
          scene: [
            ['lan', 'Kau ni dulu langgar pagar sekolah, kan?'],
            ['you', 'Pagar tu yang salah.'],
            ['lan', 'Bagus. Aku perlukan orang yang tak takut pagar.', 'close'],
          ],
          who: 'lan',
          at: YARD,
        },
      ],
    },
    {
      name: 'Kereta Siapa',
      at: YARD,
      who: 'lan',
      pay: 2500,
      call: 'Weh. Kereta aku dah jumpa. Masalahnya, orang lain pun dah jumpa.',
      opt: [{ t: 'Rembat tanpa kena nampak', ok: (S) => !S.f.alert }, { t: 'Kereta sampai 75% ke atas', ok: (S) => S.car?.health >= 75 }],
      steps: [
        {
          scene: [
            ['lan', 'Rimau tarik Si Jingga. Kereta aku. Sepuluh tahun aku bina.'],
            ['you', 'Kau nangis ke?'],
            ['lan', 'Habuk. Bengkel memang banyak habuk.', 'close'],
            ['lan', 'Dua orang jaga. Alarm dia terus ke balai. Lepas tu, kau tahu la.'],
          ],
        },
        {
          take: 'concept',
          name: 'Si Jingga',
          x: LOT.k.x,
          z: LOT.k.z,
          yaw: LOT.k.yaw,
          paint: 0xe07a08,
          guards: [
            [[5, 7], [-6, 8]],
            [[-7, -6], [-1, -8], [8, -6]],
          ],
          text: 'Rembat balik Si Jingga. Cangkung dengan C',
        },
        {
          lose: 1,
          wanted: 2,
          text: 'Alarm dah berbunyi! Hilangkan polis',
          talk: [
            ['lan', 'Kau dah dapat? Aku dengar siren. Ke tu lagu?'],
            ['you', 'Siren.'],
            ['lan', 'Belok masuk lorong. Diorang tak boleh kejar apa yang diorang tak nampak.'],
          ],
        },
        { drive: kerb(YARD), text: 'Hantar Si Jingga ke bengkel', cp: 1 },
        {
          scene: [
            ['lan', 'Jingga... abang minta maaf, sayang.', 'low'],
            ['you', 'Aku tunggu kat luar ke?'],
            ['lan', 'Nah, hadiah. Botol nitro. Tekan Shift masa memandu. Jangan masa parking.'],
            ['lan', 'Lagi satu. Siapa pun tanya, kereta ni tak pernah wujud.', 'close'],
          ],
          who: 'lan',
          at: YARD,
        },
      ],
    },
    {
      name: 'Kopi Jangan Tumpah',
      at: KOPI,
      who: 'seng',
      pay: 2000,
      call: 'Aiya, budak kecik dah besar! Mari kopitiam. Uncle ada kerja, bukan makan free.',
      opt: [{ t: 'Tumpah bawah 25%', ok: (S) => (S.f.spill || 0) < 25 }, under(5)],
      steps: [
        {
          scene: [
            ['seng', 'Balai order dua belas white coffee. Tapi barang semua habis.'],
            ['you', 'Uncle hantar kopi kat polis?'],
            ['seng', 'Polis mengantuk, siapa tangkap Rimau? Aiya, guna otak.', 'close'],
            ['seng', 'Biji kopi, majerin, garam laut. Resipi ayah kau. Jangan bagi tahu orang KL.'],
          ],
        },
        {
          collect: [
            { ...kerb(P.spot(150, 100)), say: ['seng', 'Biji kopi? Bagus. Cium dulu, kalau bau tayar, tukar.'] },
            { ...kerb(MAT), say: ['seng', 'Majerin tu kena letak masa sangai. Itu rahsia nombor satu.'] },
            { ...kerb(P.spot(-120, 235)), say: ['seng', 'Garam sikit je! Rahsia nombor dua. Nombor tiga, uncle dah lupa.'] },
          ],
          car: 1,
          work: 0.8,
          act: 'Ambil barang',
          time: 210,
          late: 'Balai dah order teh',
          text: 'Kutip bahan kopi, berhenti tepi kedai',
        },
        { drive: kerb(KOPI), text: 'Bawa bahan balik ke kopitiam', cp: 1 },
        {
          scene: [
            ['seng', 'Ha, siap. Dua belas cawan. Penuh sampai atas.', 'close'],
            ['you', 'Penutup mana?'],
            ['seng', 'Penutup itu untuk orang tak yakin diri.'],
          ],
          who: 'seng',
          at: KOPI,
        },
        {
          drive: kerb(BALAI),
          careful: 'Kopi',
          time: 130,
          late: 'Kopi dah sejuk',
          text: 'Hantar kopi ke balai. Brek dan pusing perlahan',
          talk: [
            ['seng', 'Pelan-pelan! Itu kopi, bukan simen!'],
            ['you', 'Uncle telefon sepanjang jalan ke?'],
            ['seng', 'Ayah kau dulu hantar naik basikal. Tak tumpah setitik.'],
          ],
        },
        {
          scene: [
            ['halim', 'Hah, sampai pun. Teman dah tiga malam tak tidor.'],
            ['you', 'Sarjan siasat Rimau?'],
            ['halim', 'Siasat, siasat. Bukti tak ade. Saksi semua takut. Yang ade, kopi ni je.', 'close'],
            ['halim', 'Kalau mike jumpe bukti, bawak ke sini. Teman tak tanye dari mane.'],
          ],
          who: 'halim',
          at: BALAI,
        },
      ],
    },
    {
      name: 'Ekor',
      at: PASAR,
      who: 'melati',
      pay: 3500,
      call: 'Van kutipan Rimau keluar tiap petang dari pasar. Datang. Bawa muka biasa.',
      opt: [{ t: 'Curiga tak pernah lebih separuh', ok: (S) => !S.f.seen }, under(5)],
      steps: [
        {
          scene: [
            ['melati', 'Van hitam tu kutip duit. Lepas tu dia hantar kat seseorang.'],
            ['you', 'Kat Rimau la.'],
            ['melati', 'Rimau tak pandai kira. Dia beli tiga tayar untuk kereta empat tayar.', 'close'],
            ['melati', 'Ekor van tu. Aku nak tahu siapa yang pegang duit sebenarnya.'],
          ],
        },
        { drive: kerb(P.spot(371, -385)), text: 'Tunggu van kutipan kat Jalan Teh Hawa', pax: ['melati'] },
        {
          tail: 'van',
          name: 'Van kutipan',
          paint: 0x14161a,
          at: { x: 385, z: -431 },
          to: { x: -60, z: -205 },
          text: 'Ekor van tu. Jangan rapat, jangan hilang',
          cp: 1,
          talk: [
            ['melati', 'Buat macam orang cari parking.'],
            ['you', 'Berapa lama?'],
            ['melati', 'Kat Ipoh? Boleh sampai subuh.'],
            ['melati', 'Kau tahu, masa Ayah masuk hospital, aku yang tandatangan hutang tu.'],
            ['you', 'Kenapa tak telefon aku?'],
            ['melati', 'Kita tengah tak bercakap. Ingat?'],
          ],
        },
        {
          photo: [
            { who: 'rimau', say: ['melati', 'Itu Rimau. Bulu kucing penuh kat baju dia.'] },
            { who: 'mimi', say: ['you', 'Perempuan ni siapa? Rimau berdiri, dia duduk senang.'] },
          ],
          show: [
            ['rimau', PADANG.x - 1, PADANG.z, Math.PI / 2],
            ['mimi', PADANG.x + 1, PADANG.z + 0.3, -Math.PI / 2],
          ],
          off: 1,
          cp: 1,
          text: 'Masuk padang, ambil gambar perjumpaan tu',
        },
        {
          scene: [
            ['melati', 'Aku kenal dia. Mimi. Akauntan. Tiap kali jumpa aku, dia minta maaf.', 'close'],
            ['you', 'Orang yang minta maaf biasanya nak keluar.'],
            ['melati', 'Atau nak masuk lagi dalam.'],
          ],
          who: 'melati',
          walk: 1,
        },
      ],
    },
    {
      name: 'Orang Dalam',
      at: WEAR,
      who: 'melati',
      pay: 5000,
      call: 'Mimi telefon aku. Dia nangis. Nangis kemas, macam ada jadual. Datang butik.',
      opt: [{ t: 'Kereta masih 40% ke atas', ok: (S) => S.f.hp >= 40 }, under(5)],
      steps: [
        {
          scene: [
            ['melati', 'Mimi nak lari. Dia ada buku hutang yang betul.'],
            ['you', 'Kau percaya?'],
            ['melati', 'Tak. Tapi buku tu aku percaya. Dia kat stesen keretapi.', 'close'],
          ],
        },
        { meet: 'mimi', x: STN.x, z: STN.z, text: 'Ambil Mimi kat stesen keretapi' },
        {
          wreck: 1,
          hunt: { total: 4, n: 2, every: 5, wait: 1, guns: 1 },
          guns: 1,
          cp: 1,
          text: 'Pandu! Mimi tembak kereta Rimau',
          talk: [
            ['mimi', 'Diorang ikut aku dari pejabat. Jalan!'],
            ['you', 'Kau pandai guna pistol?'],
            ['mimi', 'Aku akauntan. Aku kira peluru.'],
            ['mimi', 'Rapat sikit. Jauh sangat, membazir.'],
          ],
        },
        {
          drive: kerb(HOME),
          text: 'Bawa Mimi ke rumah sewa',
          cp: 1,
          talk: [
            ['you', 'Kenapa baru sekarang kau nak keluar?'],
            ['mimi', 'Sebab dulu aku tak ada pemandu.'],
            ['mimi', 'Orang tak pernah nampak akauntan. Itu masalah dia. Itu kelebihan dia.'],
          ],
        },
        {
          scene: [
            ['mimi', 'Buku satu. Tapi geran kedai semua, Rimau simpan kat laman tepi sungai.'],
            ['you', 'Berapa kedai?'],
            ['mimi', 'Empat puluh satu. Satu bandar lama. Kau ingat dia nak jual kopi?', 'close'],
            ['melati', 'Kita ambil balik. Semua.'],
          ],
          who: 'mimi',
          also: 'melati',
          at: HOME,
          walk: 1,
        },
      ],
    },
    // ================= BABAK 2 =================
    {
      name: 'Kapcai Malam',
      at: PASAR,
      who: 'kavi',
      pay: 6000,
      call: 'Dei, kau yang bawa Si Jingga tu? Malam ni, depan pasar. Bawa nyawa lebih.',
      opt: [{ t: 'Tak jatuh motor', ok: (S) => !S.f.fell }, under(3)],
      steps: [
        {
          hour: 22.5,
          scene: [
            ['kavi', 'Kau nak pinjam lori aku? Lori aku tak naik sembarang orang.'],
            ['you', 'Macam mana nak naik pangkat?'],
            ['kavi', 'Kapcai. Satu pusingan. Menang, aku ikut kau. Kalah, kau basuh lori.', 'close'],
            ['kavi', 'Tiga lawan. Yang baju hijau tu suka himpit. Seri, jom.'],
          ],
        },
        { take: BIKE(), name: 'Kapcai Kavi', x: PASAR.k.x, z: PASAR.k.z, yaw: PASAR.k.yaw, paint: 0x0e6b4b, text: 'Naik kapcai Kavi' },
        {
          race: [
            [300, 215],
            [440, 245],
            [560, 285],
            [650, 170],
            [715, 40],
            [610, 5],
            [480, -30],
            [365, -70],
            [335, 90],
          ],
          rivals: 3,
          with: BIKE(),
          names: ['Ayie', 'Baju Hijau', 'Jo Laju'],
          speed: 21,
          cp: 1,
          text: 'Menang lumba kapcai',
        },
        {
          scene: [
            ['kavi', 'Aiyo! Kau potong aku punya orang dalam selekoh kedai mamak!', 'low'],
            ['you', 'Jadi, lori?'],
            ['kavi', 'Lori, aku, sekali termos teh. Tapi satu syarat. Aku tak pandu masa hujan.'],
            ['you', 'Kenapa?'],
            ['kavi', 'Syarat ialah syarat, macha.', 'close'],
          ],
          who: 'kavi',
          at: PASAR,
        },
      ],
    },
    {
      name: 'Laman Rimau',
      at: HOME,
      who: 'mimi',
      pay: 7000,
      call: 'Pengawal laman tukar syif lepas tengah malam. Pakai kasut yang tak berbunyi.',
      opt: [{ t: 'Langsung tak kena nampak', ok: (S) => !S.f.alert }, { t: 'Tumbangkan dua orang senyap-senyap', ok: (S) => (S.f.quiet || 0) >= 2 }],
      steps: [
        {
          hour: 1,
          scene: [
            ['mimi', 'Laman tepi sungai. Senarai geran dalam pejabat, kunci depot dalam laci.'],
            ['you', 'Pengawal?'],
            ['mimi', 'Lima. Diorang tengok depan je. Rimau tak bayar untuk tengok belakang.', 'close'],
            ['mimi', 'Cangkung. Datang dari belakang. Dan tolong, jangan jadi hero.'],
          ],
        },
        { drive: kerb(spot(40, 245)), text: 'Pergi ke laman tepi sungai' },
        {
          sneak: [
            [[-14, -22], [12, -20]],
            [[20, -10], [20, 14], [6, 10]],
            [[-22, 2], [-8, 4], [-10, 18]],
            [[2, 22], [18, 26]],
            [[-2, -6], [8, 2]],
          ],
          ...LAMAN,
          goals: [
            { x: LAMAN.x + 13, z: LAMAN.z + 3, text: 'Masuk laman. Cari senarai geran', work: 3, act: 'Ambil gambar senarai', say: ['mimi', 'Hantar gambar tu kat aku. Aku simpan.'] },
            { x: LAMAN.x - 16, z: LAMAN.z + 13, text: 'Cari kunci depot timah', work: 2.5, act: 'Ambil kunci', say: ['you', 'Dah dapat. Ada kucing kat sini. Gemuk.'] },
            { x: LAMAN.x - 26, z: LAMAN.z - 34, r: 4, text: 'Keluar dari laman' },
          ],
          cover: [
            [-6, -14, 0.1, 1],
            [8, -12, 1.4, 1],
            [15, -4, 0.2, 1],
            [2, 5, 1.5, 1],
            [-14, 8, 0.1, 1],
            [-4, 15, 0.3, 1],
            [12, 18, 1.3, 1],
            [-20, -8, 1.4],
            [-12, -4, 0.3],
            [22, 4, 1.2],
            [-8, 24, 0.4],
            [-24, 16, 0.9],
          ],
          cp: 1,
          text: '',
        },
        {
          scene: [
            ['rimau', 'Comel? Comel, mana kau sayang? Siapa biar pintu buka ni?', 'low'],
            ['you', 'Mimi, aku nampak nama pelik atas senarai. Delima Holdings.'],
            ['mimi', 'Syarikat kosong. Biasa la. Jangan pening pasal tu.', 'close'],
          ],
          who: 'mimi',
          at: HOME,
          walk: 1,
        },
      ],
    },
    {
      name: 'Lori Timah',
      at: YARD,
      who: 'kavi',
      pay: 9000,
      call: 'Kunci depot dah ada, kan? Lori dah isi minyak. Termos pun dah penuh.',
      opt: [{ t: 'Lori sampai 60% ke atas', ok: (S) => S.f.lori >= 60 }, { t: 'Musnahkan lima kereta Rimau', ok: (S) => (S.f.kills || 0) >= 5 }],
      steps: [
        {
          hour: 16.5,
          scene: [
            ['kavi', 'Jongkong timah. Rimau beli guna duit orang. Dua tan.'],
            ['lan', 'Kita ambil, kita jual, kita tebus geran. Senang.'],
            ['you', 'Benda senang selalunya ada orang tembak.'],
            ['kavi', 'Sebab tu kau jaga belakang aku. Lan ikut kau.', 'close'],
          ],
          also: 'lan',
        },
        {
          drive: kerb(DEPOT),
          text: 'Pergi ke depot timah kat Greentown',
          pax: ['lan'],
          talk: [
            ['lan', 'Kau tak rasa pelik? Rimau selalu tahu kita kat mana.'],
            ['you', 'Kau rasa ada orang bagi tahu?'],
            ['lan', 'Entah. Aku cakap je. Panas eh hari ni.'],
          ],
        },
        {
          escort: LORRY(),
          name: 'Lori Kavi',
          who: 'kavi',
          paint: 0x1f5f8a,
          load: 1,
          at: DEPOT.k,
          to: kerb(YARD),
          hunt: { total: 7, n: 2, every: 9, wait: 8, on: 'buddy' },
          guns: 1,
          cp: 1,
          text: 'Lindung lori. Himpit dan langgar kereta Rimau',
          talk: [
            ['kavi', 'Dei, lori ni dua tan timah. Brek dia sekadar cadangan.'],
            ['lan', 'Cucuk bontot diorang, biar berpusing!'],
          ],
        },
        {
          scene: [
            ['kavi', 'Sampai! Teh pun tak tumpah!', 'low'],
            ['lan', 'Seratus lapan puluh ribu, kalau jual elok-elok.'],
            ['mimi', 'Tak cukup. Rimau naikkan harga tebus. Kita perlu satu kerja lagi.', 'close'],
            ['you', 'Kerja apa?'],
            ['mimi', 'Yang berkilat.'],
          ],
          who: 'kavi',
          also: ['mimi', 'lan'],
          at: YARD,
          walk: 1,
        },
      ],
    },
    {
      name: 'Emas Delima',
      at: HOME,
      who: 'mimi',
      pay: 12000,
      call: 'Kedai Emas Delima. Aku dah buat dua rancangan. Dua-dua ada warna.',
      opt: [{ t: 'Sapu ketiga-tiga rak', ok: (S) => S.f.bags >= 3 }, { t: 'Keluar sebelum penggera berbunyi', ok: (S) => !S.f.late && (S.f.noise || 0) < 3 }],
      steps: [
        {
          scene: [
            ['mimi', 'Peti besi kat belakang kaunter. Tiga nombor. Rak kaca, tiga.'],
            ['you', 'Kau tahu semua kunci kedai ni macam rumah sendiri.'],
            ['mimi', 'Aku buat akaun diorang. Jadi, macam mana?', 'close'],
          ],
          set: 'loud',
          choice: [
            { t: 'Senyap', info: 'Pukul dua pagi. Kedai kosong. Buka peti besi, jangan bising.' },
            { t: 'Kecoh', info: 'Tengah hari. Acu tauke, sapu, lari dari empat bintang.' },
          ],
        },
        { drive: kerb(P.EMAS), hour: 2, when: (S) => !S.f.loud, text: 'Pergi ke Kedai Emas Delima', talk: [['mimi', 'Kavi dah padamkan lampu jalan. Kau ada masa sampai subuh.'], ['kavi', 'Aku tak padam. Lampu tu memang rosak setahun.']] },
        { drive: kerb(P.EMAS), hour: 12, when: (S) => S.f.loud, text: 'Pergi ke Kedai Emas Delima', talk: [['kavi', 'Aku tunggu isyarat. Isyarat dia apa?'], ['you', 'Orang menjerit.'], ['kavi', 'Seri. Jelas.']] },
        { enter: 'emas', empty: 1, when: (S) => !S.f.loud, act: 'Umpil pintu', text: 'Masuk kedai emas', cp: 1 },
        { enter: 'emas', when: (S) => S.f.loud, act: 'Serbu', text: 'Masuk kedai emas', cp: 1 },
        { crack: 3, when: (S) => !S.f.loud, calm: 1 },
        { holdup: 5, when: (S) => S.f.loud, calm: 1, text: 'Acu senjata pada tauke. Tahan klik kanan' },
        { sweep: 32, when: (S) => !S.f.loud, calm: 1 },
        { sweep: 24, when: (S) => S.f.loud, calm: 1 },
        {
          lose: 1,
          when: (S) => S.f.loud || S.f.late || S.f.noise > 2,
          wanted: (S) => (S.f.loud ? 4 : 2),
          text: 'Lari! Hilangkan semua polis',
          help: 'Kavi tutup satu lagi simpang. Polis dah kurang',
          cp: 1,
          talk: [
            ['kavi', 'Aku dah tutup satu simpang dengan lori. Yang lain, pandai-pandai kau!'],
            ['mimi', 'Masuk lorong. Tukar arah. Jangan lurus.'],
          ],
        },
        {
          drive: kerb(YARD),
          text: 'Bawa emas ke bengkel',
          cp: 1,
          talk: [
            ['you', 'Lan? Aku dah nak sampai. Buka pintu.'],
            ['you', 'Lan?'],
          ],
        },
        {
          fight: [
            [9, 5],
            [-10, 4],
            [6, -8],
            [-7, -9],
            [13, -3],
          ],
          ...pick(YARD),
          cover: [
            [2.5, 1.5, 0.2],
            [-3, 1.8, 1.3],
            [5, -2, 0.7],
            [-5.5, -2.5, 0.1],
          ],
          text: 'Perangkap! Lawan orang Rimau',
          cp: 1,
        },
        {
          scene: [
            ['you', 'Diorang tunggu aku. Diorang tahu masa, tahu tempat.'],
            ['mimi', 'Empat orang je yang tahu rancangan ni.', 'close'],
            ['you', 'Dan Lan tak ada.'],
            ['mimi', 'Aku simpan emas tu. Kau pergi kopitiam. Rimau dah gerak ke sana.', 'low'],
          ],
          who: 'mimi',
          at: YARD,
          walk: 1,
        },
      ],
    },
    {
      name: 'Kopitiam Tak Tutup',
      at: KOPI,
      who: 'melati',
      pay: 12000,
      call: 'Diorang nak bakar kopitiam Ayah malam ni. Aku tak nak lari. Kau?',
      opt: [{ t: 'Kopitiam masih 60% ke atas', ok: (S) => S.f.shop >= 60 }, fit(50)],
      steps: [
        {
          hour: 21,
          scene: [
            ['melati', 'Ayah buka kedai ni masa banjir. Masa mogok. Masa dia sendiri demam.'],
            ['seng', 'Lima puluh tahun tak pernah tutup awal. Malam ni pun tidak.'],
            ['kavi', 'Aku dah parking lori kat simpang. Diorang kena jalan kaki.', 'close'],
            ['you', 'Uncle, masuk dapur.'],
            ['seng', 'Dapur ada kuali. Uncle memang nak masuk dapur.', 'low'],
          ],
          also: ['seng', 'kavi'],
        },
        {
          waves: [3, 5, 6],
          ...pick(KOPI),
          from: [spot(-105, -12), spot(68, 38), spot(-40, 75)],
          friends: [
            ['kavi', 3, 0.6],
            ['melati', -3, 0.4],
          ],
          cover: [
            [4.2, 0.4, 0.3],
            [-4.4, 0.3, 1.2],
            [7, -0.2, 0.1],
            [-7.5, 0.2, 0.2],
          ],
          lines: [
            ['kavi', 'Diorang datang! Dari dua belah!'],
            ['melati', 'Lagi! Jaga pintu!'],
            ['seng', 'Itu cermin mahal! Pukul dia, bukan cermin!'],
          ],
          text: '',
        },
        {
          scene: [
            ['seng', 'Sudah? Bagus. Siapa nak kopi?', 'low'],
            ['melati', 'Tengok telefon budak ni. Ada mesej. Masa rompak, tempat, semua.'],
            ['you', 'Siapa hantar?'],
            ['melati', 'Nombor budak suruhan. Epul. Dia selalu lepak kedai Pak Mat.', 'close'],
          ],
          who: 'melati',
          also: ['seng', 'kavi'],
          at: KOPI,
          walk: 1,
        },
      ],
    },
    // ================= BABAK 3 =================
    {
      name: 'Lari, Epul',
      at: MAT,
      who: 'seng',
      pay: 9000,
      call: 'Epul ada kat kedai Pak Mat. Makan keropok. Cepat, dia makan laju.',
      opt: [{ t: 'Tangkap dalam 50 saat', ok: (S) => S.f.caught < 50 }, fit(80)],
      steps: [
        {
          hour: 9,
          scene: [
            ['epul', 'Bang! Eh, kak! Eh... saya beli keropok je!'],
            ['you', 'Siapa suruh kau hantar mesej tu?'],
            ['epul', 'Mesej apa? Saya buta huruf! Huruf besar je saya tahu!', 'close'],
            ['epul', 'Eh, tu kereta siapa kena tarik?'],
          ],
          who: 'epul',
          walk: 1,
        },
        {
          foot: [
            [-96, -8],
            [-55, 5],
            [-42, 45],
            [-70, 100],
            [-20, 112],
            [30, 125],
            [52, 60],
            [66, 10],
            [30, -55],
            [-30, -80],
            [-90, -108],
            [-115, -30],
          ],
          name: 'Epul',
          speed: 4.8,
          text: 'Kejar Epul! Shift untuk pecut',
          talk: [
            ['epul', 'Tolong! Peminat gila!'],
            ['you', 'Aku tak ada nafas nak lawak, Epul!'],
            ['epul', 'Saya dulu wakil sekolah! Lari pagar!'],
          ],
        },
        {
          scene: [
            ['epul', 'Okey! Okey! Bukan saya punya idea!', 'low'],
            ['epul', 'Abang Lan. Dia bagi duit, saya hantar mesej kat orang Rimau.'],
            ['you', 'Lan? Lan bengkel?'],
            ['epul', 'Dia nangis masa bagi. Dia kata Rimau pegang geran bengkel dia. Kalau tak, anak dia berhenti belajar.', 'close'],
          ],
          who: 'epul',
          walk: 1,
        },
        { drive: kerb(YARD), text: 'Pergi cari Lan kat bengkel', cp: 1, talk: [['you', 'Kak. Orang dalam tu, Lan.'], ['melati', 'Lan yang ajar kau tunggang basikal.'], ['you', 'Aku tahu.']] },
        {
          scene: [
            ['kavi', 'Kau lambat. Lan pergi jumpa Rimau. Nak tarik balik semua.'],
            ['kavi', 'Diorang tinggalkan dia kat tebing sungai hilir. Berikat.', 'close'],
            ['you', 'Dan ramalan cuaca?'],
            ['kavi', 'Jangan tanya, macha.'],
          ],
          who: 'kavi',
          at: YARD,
        },
      ],
    },
    {
      name: 'Hujan Lebat',
      at: YARD,
      who: 'kavi',
      pay: 11000,
      call: 'Air sungai dah naik. Kalau nak marah Lan pun, kena selamatkan dia dulu.',
      opt: [{ t: 'Sampai dengan lebih 15 saat', ok: (S) => S.f.spare >= 15 }, { t: 'Kereta masih 60% ke atas', ok: (S) => S.f.hp >= 60 }],
      steps: [
        {
          hour: 17.5,
          rain: 1,
          scene: [
            ['kavi', 'Tiga tahun lepas, malam macam ni, lori abang aku masuk sungai.'],
            ['you', 'Kau tak payah ikut.'],
            ['kavi', 'Kau pandu. Aku duduk sebelah. Kalau aku jerit, itu sokongan moral.', 'close'],
          ],
        },
        { take: 'offroad', name: 'Pacuan Kavi', x: YARD.k.x, z: YARD.k.z, yaw: YARD.k.yaw, paint: 0x28583f, text: 'Naik pacuan empat roda Kavi' },
        {
          race: [
            [95, 32],
            [146, 128],
            [128, 236],
            [212, 278],
            [282, 368],
            [425, 420],
            [440, 545],
            [300, 598],
            [190, 566],
          ],
          time: 50,
          more: 8,
          storm: 1,
          pax: ['kavi'],
          cp: 1,
          mood: 'kejar',
          text: 'Ikut sungai sebelum air naik',
          talk: [
            ['kavi', 'Jalan licin! Brek awal!'],
            ['kavi', 'Kiri kau tu sungai. SUNGAI!'],
            ['kavi', 'Aku okey. Aku okey. Aku tak okey. Aku okey.'],
            ['you', 'Cakap pasal teh kau.'],
            ['kavi', 'Teh... halia. Gula lebih. Abang aku yang ajar.'],
          ],
        },
        { go: { x: TEBING.x, z: TEBING.z }, r: 2.4, work: 3.5, act: 'Buka ikatan Lan', show: [['lan', TEBING.x, TEBING.z + 1.2, Math.PI]], off: 1, time: 45, late: 'Air dah naik', text: 'Lan kat tebing! Keluar dan buka ikatan dia', cp: 1 },
        {
          scene: [
            ['lan', 'Kau patut tinggalkan aku.', 'low'],
            ['you', 'Memang. Aku fikir sepanjang jalan.'],
            ['lan', 'Dia kata bagi maklumat, bengkel aku selamat. Lepas tu dia minta lagi. Lagi.'],
            ['lan', 'Aku jual kawan untuk sebuah bengkel. Bengkel tu pun dah tak berbunyi sama.', 'close'],
            ['kavi', 'Aku duduk dalam kereta masa hujan. Kau boleh minta maaf. Kita dua-dua buat benda susah hari ni.'],
            ['lan', 'Esok Rimau lari ke utara. Tiga kereta. Aku tahu jalan dia.'],
          ],
          who: 'lan',
          also: 'kavi',
          at: TEBING,
        },
      ],
    },
    {
      name: 'Konvoi',
      at: YARD,
      who: 'lan',
      pay: 14000,
      call: 'Konvoi Rimau dah gerak. Aku ada kat bengkel. Kali ni aku pihak kau. Betul-betul.',
      opt: [{ t: 'Musnahkan tiga kereta pengiring', ok: (S) => (S.f.kills || 0) >= 3 }, under(5)],
      steps: [
        {
          hour: 18.3,
          rain: 0,
          scene: [
            ['lan', 'Ambil kereta baru ni. Aku bina untuk anak aku. Dia pilih warna.'],
            ['you', 'Kalau hancur?'],
            ['lan', 'Aku bina lagi. Aku pandai bina. Aku tak pandai jaga.', 'close'],
          ],
        },
        { take: 'hypercar', name: 'Si Biru', x: YARD.k.x, z: YARD.k.z, yaw: YARD.k.yaw, paint: 0x0b3f8f, text: 'Naik Si Biru' },
        {
          chase: 'concept',
          name: 'Kereta Rimau',
          paint: 0x0c0d0f,
          pax: ['lan'],
          guns: 1,
          hunt: { total: 5, n: 2, every: 6, wait: 3, guns: 1, type: 'suv', name: 'Pengiring', paint: 0x15171b, hp: 85 },
          speed: 31,
          cp: 1,
          gone: 'Rimau dah lepas ke utara',
          text: 'Hentikan kereta Rimau',
          talk: [
            ['lan', 'Tu dia! Kereta hitam, tingkap gelap, selera teruk!'],
            ['lan', 'Pengiring jangan layan lama. Kejar yang tengah!'],
          ],
        },
        {
          scene: [
            ['rimau', 'Okey! Okey! Jangan pukul muka. Aku ada karaoke malam ni.', 'low'],
            ['you', 'Geran kedai. Semua.'],
            ['rimau', 'Kau ingat aku ada? Tengok nama kat bawah tu. Bukan nama aku.', 'close'],
            ['lan', 'Delima Holdings. Pengarah tunggal... Mimi.'],
            ['rimau', 'Aku ni muka je. Dia yang kira. Dia bagi aku duit poket. Aku. Rimau. Duit poket.', 'close'],
            ['rimau', 'Kau rompak kedai emas dia untuk dia. Insurans bayar, emas dia simpan, kau yang masuk berita.'],
            ['rimau', 'Kalau kau jumpa dia, tanya mana Comel. Kucing tu tak bersalah.', 'low'],
          ],
          who: 'rimau',
          also: 'lan',
          here: 1,
          walk: 1,
        },
      ],
    },
    {
      name: 'Satu Ipoh Cari Kau',
      at: HOME,
      who: 'melati',
      pay: 16000,
      call: 'Muka kau ada kat TV. Gambar lama pulak tu. Balik rumah, cepat.',
      opt: [{ t: 'Kereta masih 35% ke atas', ok: (S) => S.f.hp >= 35 }, under(4)],
      steps: [
        {
          hour: 19.6,
          scene: [
            ['melati', 'Mimi bagi polis rakaman rompakan. Dia potong bahagian dia.'],
            ['you', 'Kemas. Macam nangis dia.'],
            ['melati', 'Diorang dah tutup jambatan. Kavi tunggu kat seberang, dekat Jalan Horley.', 'close'],
            ['melati', 'Aku tak lari lima tahun lepas masa Ayah sakit. Kau yang lari. Kali ni, lari la betul-betul.', 'low'],
          ],
        },
        { take: 'coupe', name: 'Kereta Ayah', x: HOME.k.x, z: HOME.k.z, yaw: HOME.k.yaw, paint: 0x5d6b72, text: 'Naik kereta lama Ayah' },
        {
          breakout: 4,
          to: kerb(spot(230, -118)),
          cp: 1,
          text: 'Pecah sekatan, seberang sungai',
          talk: [
            ['melati', 'Helikopter! Diorang keluarkan helikopter untuk kau!'],
            ['you', 'Patutnya aku rasa istimewa ke?'],
            ['melati', 'Cari celah tepi sekatan. Jangan langgar tengah.'],
          ],
        },
        {
          breakout: 5,
          to: kerb(SOROK),
          cp: 1,
          text: 'Sampai ke tempat sorok Kavi',
          talk: [
            ['kavi', 'Aku dah buka pintu gudang. Masuk laju, aku tutup laju!'],
            ['kavi', 'Kalau kau bawa helikopter tu masuk sekali, aku marah.'],
          ],
        },
        {
          scene: [
            ['halim', 'Jangan lari. Teman sorang je. Tengah makan ni.', 'low'],
            ['you', 'Sarjan nak tangkap aku?'],
            ['halim', 'Teman tengok rakaman tu tiga kali. Ade orang potong. Kerja kemas, terlalu kemas.'],
            ['halim', 'Mimi naik keretapi malam esok. Bawak teman buku asal dia. Yang tulis tangan.', 'close'],
            ['halim', 'Lepas tu teman tak nampak lori timah, tak nampak kedai emas. Mate teman ni memang rabun.'],
          ],
          who: 'halim',
          also: 'kavi',
          at: SOROK,
          walk: 1,
        },
      ],
    },
    {
      name: 'Platform Akhir',
      at: KOPI,
      who: 'melati',
      pay: 25000,
      call: 'Keretapi terakhir pukul sebelas. Uncle dah bancuh kopi. Semua orang ada. Datang.',
      opt: [{ t: 'Nyawa kau 40% ke atas', ok: () => G.player.hp >= 40 }, under(8)],
      steps: [
        {
          hour: 22.4,
          rain: 0,
          scene: [
            ['melati', 'Lepas malam ni, aku nak buka kedai macam biasa. Itu je impian aku.'],
            ['seng', 'Minum dulu. Orang lapar buat keputusan bodoh.'],
            ['lan', 'Aku kat depan. Kali ni, kalau ada peluru, aku yang kena dulu.', 'close'],
            ['kavi', 'Drama betul. Jom.', 'low'],
          ],
          also: ['seng', 'lan'],
        },
        {
          drive: kerb(STN),
          text: 'Pergi ke stesen keretapi',
          pax: ['kavi'],
          talk: [
            ['mimi', 'Aku tahu kau dengar ni. Aku tak pernah tipu kau. Aku cuma tak habiskan ayat.'],
            ['you', 'Empat puluh satu kedai, Mimi.'],
            ['mimi', 'Aku kira duit orang sejak umur sembilan belas. Tak ada seorang pun tanya nama aku.'],
          ],
        },
        {
          fight: [
            [-10, -7],
            [9, -10],
            [-13, 5],
            [12, 6],
            [2, -14],
            [-4, 12],
          ],
          ...FORE,
          dye: 0x3a4660,
          hp: 65,
          off: 1,
          friends: [
            ['lan', 14, 16],
            ['kavi', 17, 9],
          ],
          cover: [
            [15, 12, 0.3],
            [10, 14, 1.2],
            [5, 5, 0.1],
            [-4, 4, 1.3],
            [-7, -4, 0.4],
            [5, -6, 1.1],
            [17, 2, 0.2],
          ],
          text: 'Tumbangkan pengawal Mimi depan stesen',
          cp: 1,
        },
        { go: { x: FORE.x - 8, z: FORE.z - 2 }, r: 2.6, text: 'Jumpa Mimi depan platform' },
        {
          scene: [
            ['mimi', 'Kau lambat dua minit. Aku dah kira kau lambat empat.', 'low'],
            ['you', 'Buku tu. Bagi sini.'],
            ['mimi', 'Rimau rosakkan orang sebab dia bodoh. Aku cuma susun. Siapa lagi jahat?'],
            ['mimi', 'Bawa buku ni ke balai, semua nama keluar. Nama Melati. Nama Lan. Nama kau.', 'close'],
            ['mimi', 'Atau bakar. Tak ada buku, tak ada hutang. Empat puluh satu kedai bebas malam ni jugak. Aku pun hilang.'],
          ],
          who: 'mimi',
          set: 'end',
          choice: [
            { t: 'Bawa buku ke balai', info: 'Mimi dan Rimau kena jawab. Kita pun sama.' },
            { t: 'Bakar buku', info: 'Semua hutang habis. Mimi naik keretapi.' },
          ],
          walk: 1,
          at: { x: FORE.x - 8, z: FORE.z - 2 },
        },
        // one way: the book to the police, with everyone it names trying to stop it
        { take: 'coupe', name: 'Kereta Ayah', when: (S) => !S.f.end, x: STN.k.x, z: STN.k.z, yaw: STN.k.yaw, paint: 0x5d6b72, text: 'Naik kereta Ayah' },
        {
          drive: kerb(BALAI),
          when: (S) => !S.f.end,
          pax: ['kavi'],
          guns: 1,
          hot: 1,
          hunt: { total: 6, n: 3, every: 4, wait: 1, guns: 1, type: 'suv', name: 'Orang Mimi', paint: 0x141a28 },
          time: 170,
          late: 'Mimi dah sampai dulu dengan peguam',
          text: 'Hantar buku ke balai',
          cp: 1,
          talk: [
            ['kavi', 'Berapa kereta dia ada?!'],
            ['you', 'Dia akauntan. Mesti ada bajet.'],
          ],
        },
        {
          when: (S) => !S.f.end,
          scene: [
            ['halim', 'Tulisan tangan die cantik. Senang teman nak baca.', 'low'],
            ['melati', 'Kami semua ada nama dalam tu, Sarjan.'],
            ['halim', 'Ade. Sebagai mangse. Yang lain tu, dakwat die kembang. Kene kopi, agaknye.', 'close'],
            ['lan', 'Geran bengkel aku dah balik. Aku ingat nak gantung. Lepas tu aku ingat, tak payah.'],
            ['melati', 'Esok kopitiam buka pukul enam. Kau jaga kaunter.'],
            ['you', 'Aku ingat nak balik KL.'],
            ['melati', 'Tak. Kau dah balik.', 'close'],
          ],
          who: 'halim',
          also: ['melati', 'lan'],
          at: BALAI,
          walk: 1,
        },
        // the other way: her guards want their wages out of that book before it burns
        {
          fight: [
            [-9, -8],
            [11, -9],
            [-14, 3],
            [13, 5],
            [0, -15],
          ],
          ...FORE,
          when: (S) => S.f.end === 1,
          dye: 0x3a4660,
          hp: 65,
          friends: [
            ['lan', 14, 16],
            ['kavi', 17, 9],
          ],
          cover: [
            [15, 12, 0.3],
            [5, 5, 0.1],
            [-4, 4, 1.3],
            [-7, -4, 0.4],
            [5, -6, 1.1],
          ],
          cp: 1,
          text: 'Pengawal nak rampas buku. Lawan',
          talk: [['kavi', 'Gaji diorang ada dalam buku tu! Diorang memang tak nak kau bakar!']],
        },
        { go: { x: FORE.x + 6, z: FORE.z + 8 }, r: 2.4, when: (S) => S.f.end === 1, work: 5, act: 'Bakar buku', fire: 1, text: 'Bakar buku dalam tong', cp: 1 },
        {
          when: (S) => S.f.end === 1,
          scene: [
            ['melati', 'Lapan ribu aku. Dua puluh ribu Pak Mat. Semua jadi abu.', 'low'],
            ['lan', 'Cantik jugak api ni.'],
            ['melati', 'Orang yang buat semua ni tengah naik keretapi, minum kopi.', 'close'],
            ['you', 'Kopi siapa?'],
            ['seng', 'Uncle bagi satu bungkus. Uncle letak garam. Banyak.', 'close'],
            ['melati', 'Sebulan lagi dia hantar poskad. Tulis: baki kosong. Terima kasih sebab tanya nama aku.'],
            ['melati', 'Dah. Esok kopitiam buka pukul enam. Kau jaga kaunter.'],
          ],
          who: 'melati',
          also: ['lan', 'seng'],
          at: { x: FORE.x + 4, z: FORE.z + 9 },
          walk: 1,
        },
      ],
    },
  ];
};
// the middle of a pavement as a plain point
function pick(q) {
  return { x: q.x, z: q.z };
}
