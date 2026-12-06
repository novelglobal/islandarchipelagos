/* CONIFER LIST (/conifers): the conifers of a pinetum to walk and tick off, each with where it comes from, one thing to know and a link.
   Works with no signal: the list is here, what is found is kept on this phone (da.conifers.v1), trees of one's own beside it (da.conifers.mine.v1).
   Its words are in admin (WORDS > CONIFER LIST) */
(function () {
  'use strict';
  /* [latin, common, family, from, one thing] */
  var T = [
    ['Abies grandis', 'Grand fir', 'Pinaceae', 'Western North America', 'Its needles smell of orange when crushed.'],
    ['Abies koreana', 'Korean fir', 'Pinaceae', 'South Korea', 'Violet-blue cones, even on a young tree.'],
    ['Abies pinsapo', 'Spanish fir', 'Pinaceae', 'Southern Spain', 'Wild only on a few mountains of Andalusia.'],
    ['Afrocarpus falcatus', 'Outeniqua yellowwood', 'Podocarpaceae', 'Southern Africa', 'One of the tallest trees in South Africa’s forests.'],
    ['Agathis australis', 'Kauri', 'Araucariaceae', 'New Zealand', 'Tāne Mahuta in Waipoua is the largest kauri alive.'],
    ['Araucaria araucana', 'Monkey puzzle', 'Araucariaceae', 'Chile and Argentina', 'Its seeds, pehuén, fed the Pehuenche people.'],
    ['Araucaria bidwillii', 'Bunya', 'Araucariaceae', 'Queensland', 'Its cones can weigh as much as ten kilograms.'],
    ['Araucaria cunninghamii', 'Hoop pine', 'Araucariaceae', 'Eastern Australia and New Guinea', 'The bark peels in hoops around the trunk.'],
    ['Araucaria heterophylla', 'Norfolk Island pine', 'Araucariaceae', 'Norfolk Island', 'Branches in even tiers, like stacked plates.'],
    ['Athrotaxis selaginoides', 'King Billy pine', 'Cupressaceae', 'Tasmania', 'Can live more than a thousand years in the highlands.'],
    ['Austrocedrus chilensis', 'Chilean cedar', 'Cupressaceae', 'Chile and Argentina', 'Grows at the dry edge of the Andes forests.'],
    ['Calocedrus decurrens', 'Incense cedar', 'Cupressaceae', 'Oregon and California', 'Most wooden pencils are made from it.'],
    ['Cathaya argyrophylla', 'Cathaya', 'Pinaceae', 'Southern China', 'Known from fossils until living trees were found in Guangxi in 1955.'],
    ['Cedrus atlantica', 'Atlas cedar', 'Pinaceae', 'Morocco and Algeria', 'Often planted in its blue-grey form.'],
    ['Cedrus deodara', 'Deodar', 'Pinaceae', 'Western Himalaya', 'Its name comes from the Sanskrit for timber of the gods.'],
    ['Cedrus libani', 'Cedar of Lebanon', 'Pinaceae', 'Lebanon, Syria and Turkey', 'The tree on Lebanon’s flag.'],
    ['Cephalotaxus harringtonii', 'Japanese plum yew', 'Taxaceae', 'Japan, Korea and China', 'Gives a medicine used against leukaemia.'],
    ['Chamaecyparis lawsoniana', 'Lawson cypress', 'Cupressaceae', 'Oregon and California', 'Hundreds of garden forms come from this one tree.'],
    ['Chamaecyparis obtusa', 'Hinoki', 'Cupressaceae', 'Japan', 'Its wood builds Shinto shrines.'],
    ['Cryptomeria japonica', 'Sugi, Japanese cedar', 'Cupressaceae', 'Japan', 'It lines the old avenue to the shrines at Nikkō.'],
    ['Cunninghamia lanceolata', 'China fir', 'Cupressaceae', 'Southern China', 'A main timber tree of southern China.'],
    ['Cupressus cashmeriana', 'Kashmir cypress', 'Cupressaceae', 'Bhutan and Arunachal Pradesh', 'Blue-green sprays that hang like curtains.'],
    ['Cupressus macrocarpa', 'Monterey cypress', 'Cupressaceae', 'California', 'Wild in just two groves near Monterey; a shelterbelt on farms across New Zealand.'],
    ['Cupressus sempervirens', 'Italian cypress', 'Cupressaceae', 'Eastern Mediterranean', 'The narrow dark spires of Tuscany.'],
    ['Dacrycarpus dacrydioides', 'Kahikatea', 'Podocarpaceae', 'New Zealand', 'New Zealand’s tallest native tree.'],
    ['Dacrydium cupressinum', 'Rimu', 'Podocarpaceae', 'New Zealand', 'Young trees weep with long hanging foliage.'],
    ['Fitzroya cupressoides', 'Alerce', 'Cupressaceae', 'Chile and Argentina', 'One tree in Chile was dated at over 3,600 years.'],
    ['Glyptostrobus pensilis', 'Chinese swamp cypress', 'Cupressaceae', 'Southern China and Vietnam', 'Very few are left in the wild.'],
    ['Halocarpus bidwillii', 'Bog pine', 'Podocarpaceae', 'New Zealand', 'A low shrub of mountain bogs.'],
    ['Juniperus communis', 'Common juniper', 'Cupressaceae', 'Across the Northern Hemisphere', 'Its berries flavour gin.'],
    ['Keteleeria davidiana', 'David’s keteleeria', 'Pinaceae', 'China and Taiwan', 'Its cones stand upright, like a fir’s.'],
    ['Lagarostrobos franklinii', 'Huon pine', 'Podocarpaceae', 'Tasmania', 'Its wood is so rich in oil it barely rots.'],
    ['Larix decidua', 'European larch', 'Pinaceae', 'Alps and Carpathians', 'A conifer that drops all its needles in autumn.'],
    ['Larix kaempferi', 'Japanese larch', 'Pinaceae', 'Japan', 'Red-brown twigs bright through winter.'],
    ['Libocedrus bidwillii', 'Pāhautea', 'Cupressaceae', 'New Zealand', 'The cedar of New Zealand’s wet mountain forests.'],
    ['Libocedrus plumosa', 'Kawaka', 'Cupressaceae', 'New Zealand', 'Found wild only in the north of the North Island.'],
    ['Manoao colensoi', 'Silver pine', 'Podocarpaceae', 'New Zealand', 'Slow growing, with wood that lasts for decades in the ground.'],
    ['Metasequoia glyptostroboides', 'Dawn redwood', 'Cupressaceae', 'Central China', 'Known from fossils before living trees were found in the 1940s.'],
    ['Phyllocladus trichomanoides', 'Tānekaha', 'Podocarpaceae', 'New Zealand', 'Flat leaf-like shoots stand in for needles.'],
    ['Picea abies', 'Norway spruce', 'Pinaceae', 'Europe', 'Old Tjikko in Sweden grows from roots about 9,500 years old.'],
    ['Picea breweriana', 'Brewer’s spruce', 'Pinaceae', 'Klamath Mountains, USA', 'Its shoots hang straight down like curtains.'],
    ['Picea omorika', 'Serbian spruce', 'Pinaceae', 'Drina valley, Serbia and Bosnia', 'Wild only in the valley of the Drina river.'],
    ['Picea pungens', 'Blue spruce', 'Pinaceae', 'Rocky Mountains', 'Sharp needles, often blue-white.'],
    ['Picea sitchensis', 'Sitka spruce', 'Pinaceae', 'Pacific coast of North America', 'The largest spruce in the world.'],
    ['Pinus contorta', 'Lodgepole pine', 'Pinaceae', 'Western North America', 'New Zealand’s worst wilding conifer in the high country.'],
    ['Pinus koraiensis', 'Korean pine', 'Pinaceae', 'Korea, Japan and Russia', 'Large seeds, eaten as pine nuts.'],
    ['Pinus longaeva', 'Great Basin bristlecone pine', 'Pinaceae', 'Western USA', 'Some living trees are more than 4,800 years old.'],
    ['Pinus montezumae', 'Montezuma pine', 'Pinaceae', 'Mexico and Guatemala', 'Long needles in fives from the high Mexican plateau.'],
    ['Pinus patula', 'Mexican weeping pine', 'Pinaceae', 'Mexico', 'Its long needles droop like hair.'],
    ['Pinus pinea', 'Stone pine', 'Pinaceae', 'Mediterranean', 'Its seeds are the pine nuts of Italian cooking.'],
    ['Pinus radiata', 'Monterey pine', 'Pinaceae', 'California and Mexico', 'Rare in the wild; the main plantation tree of New Zealand.'],
    ['Pinus strobus', 'Eastern white pine', 'Pinaceae', 'Eastern North America', 'The tallest tree of eastern North America.'],
    ['Pinus sylvestris', 'Scots pine', 'Pinaceae', 'Europe and Asia', 'The widest spread pine in the world.'],
    ['Pinus wallichiana', 'Bhutan pine', 'Pinaceae', 'Himalaya', 'Soft blue needles hang in fives.'],
    ['Platycladus orientalis', 'Chinese thuja', 'Cupressaceae', 'China and Korea', 'Planted at temples in China for centuries.'],
    ['Podocarpus macrophyllus', 'Yew plum pine', 'Podocarpaceae', 'Japan and China', 'Its seeds sit on a fleshy purple stalk.'],
    ['Podocarpus totara', 'Tōtara', 'Podocarpaceae', 'New Zealand', 'Māori carved waka from its trunks.'],
    ['Prumnopitys ferruginea', 'Miro', 'Podocarpaceae', 'New Zealand', 'Its red fruit is a favourite of kererū.'],
    ['Prumnopitys taxifolia', 'Mataī', 'Podocarpaceae', 'New Zealand', 'Its bark flakes off in round scales.'],
    ['Pseudolarix amabilis', 'Golden larch', 'Pinaceae', 'Eastern China', 'Its needles turn gold before they fall.'],
    ['Pseudotsuga menziesii', 'Douglas fir', 'Pinaceae', 'Western North America', 'The bracts sticking out of its cones look like mouse tails.'],
    ['Saxegothaea conspicua', 'Prince Albert’s yew', 'Podocarpaceae', 'Chile and Argentina', 'Named for Prince Albert of Saxe-Coburg-Gotha.'],
    ['Sciadopitys verticillata', 'Japanese umbrella pine', 'Sciadopityaceae', 'Japan', 'The only living species of its family.'],
    ['Sequoia sempervirens', 'Coast redwood', 'Cupressaceae', 'California and Oregon', 'The tallest trees alive, over 115 metres.'],
    ['Sequoiadendron giganteum', 'Giant sequoia', 'Cupressaceae', 'Sierra Nevada, California', 'The largest trees on Earth by volume.'],
    ['Taiwania cryptomerioides', 'Taiwania', 'Cupressaceae', 'Taiwan and southern China', 'One of the tallest trees in Asia.'],
    ['Taxodium distichum', 'Bald cypress', 'Cupressaceae', 'South-eastern USA', 'Grows knees up out of swamp water.'],
    ['Taxus baccata', 'Yew', 'Taxaceae', 'Europe', 'Every part but the red flesh is poisonous.'],
    ['Tetraclinis articulata', 'Sandarac', 'Cupressaceae', 'North Africa, Spain and Malta', 'Its resin made a varnish for paintings and violins.'],
    ['Thuja plicata', 'Western red cedar', 'Cupressaceae', 'Pacific North America', 'Light wood that resists rot; carved into canoes and poles.'],
    ['Torreya californica', 'California nutmeg', 'Taxaceae', 'California', 'Its seed looks like a nutmeg.'],
    ['Tsuga heterophylla', 'Western hemlock', 'Pinaceae', 'Pacific North America', 'Its leading shoot always droops.'],
    ['Wollemia nobilis', 'Wollemi pine', 'Araucariaceae', 'New South Wales', 'Known only from fossils until found in a canyon in 1994.'],
    ['Abies balsamea', 'Balsam fir', 'Pinaceae', 'Canada and north-eastern USA', 'Its resin, Canada balsam, once sealed microscope slides.'],
    ['Abies bracteata', 'Santa Lucia fir', 'Pinaceae', 'California', 'Its cones bristle with long spiny bracts.'],
    ['Abies cephalonica', 'Greek fir', 'Pinaceae', 'Greece', 'From the mountains of Greece and the island of Kefalonia.'],
    ['Abies concolor', 'White fir', 'Pinaceae', 'Western USA', 'Long soft needles in blue-grey.'],
    ['Abies fraseri', 'Fraser fir', 'Pinaceae', 'Southern Appalachians', 'Wild only on the high peaks of the southern Appalachians.'],
    ['Abies lasiocarpa', 'Subalpine fir', 'Pinaceae', 'Rocky Mountains', 'Grows up to the tree line as a narrow spire.'],
    ['Abies nordmanniana', 'Nordmann fir', 'Pinaceae', 'Caucasus', 'A favourite Christmas tree in Europe.'],
    ['Abies numidica', 'Algerian fir', 'Pinaceae', 'Algeria', 'Wild only on two mountains in Algeria.'],
    ['Abies pindrow', 'Pindrow fir', 'Pinaceae', 'Western Himalaya', 'Long dark needles from the Himalayan forests.'],
    ['Abies procera', 'Noble fir', 'Pinaceae', 'Cascade Range, USA', 'Big upright cones, their bracts folded down over the scales.'],
    ['Abies religiosa', 'Sacred fir', 'Pinaceae', 'Mexico', 'Monarch butterflies spend the winter in its forests.'],
    ['Abies spectabilis', 'East Himalayan fir', 'Pinaceae', 'Himalaya', 'Violet cones high in the Himalaya.'],
    ['Abies veitchii', 'Veitch’s fir', 'Pinaceae', 'Japan', 'Needles silver-white underneath.'],
    ['Agathis macrophylla', 'Pacific kauri', 'Araucariaceae', 'Fiji, Vanuatu and the Solomon Islands', 'A kauri of the tropical Pacific islands.'],
    ['Agathis robusta', 'Queensland kauri', 'Araucariaceae', 'Queensland and New Guinea', 'A tall straight trunk with flaking bark.'],
    ['Araucaria angustifolia', 'Paraná pine', 'Araucariaceae', 'Southern Brazil and Argentina', 'Its seeds, pinhão, are eaten through the southern Brazilian winter.'],
    ['Araucaria columnaris', 'Cook pine', 'Araucariaceae', 'New Caledonia', 'Leans toward the equator wherever it is planted.'],
    ['Athrotaxis cupressoides', 'Pencil pine', 'Cupressaceae', 'Tasmania', 'Grows beside the lakes of the Central Plateau.'],
    ['Callitris rhomboidea', 'Oyster Bay pine', 'Cupressaceae', 'Eastern Australia and Tasmania', 'Small cones in a six-pointed star.'],
    ['Cephalotaxus fortunei', 'Chinese plum yew', 'Taxaceae', 'China', 'Long glossy needles in two flat rows.'],
    ['Chamaecyparis pisifera', 'Sawara cypress', 'Cupressaceae', 'Japan', 'Tiny round cones, like peas.'],
    ['Cupressus arizonica', 'Arizona cypress', 'Cupressaceae', 'South-western USA and Mexico', 'Blue-grey foliage and smooth red bark.'],
    ['Cupressus funebris', 'Chinese weeping cypress', 'Cupressaceae', 'China', 'Planted at graves and temples in China.'],
    ['Cupressus goveniana', 'Gowen cypress', 'Cupressaceae', 'California', 'Wild in only a few groves near Monterey.'],
    ['Cupressus lusitanica', 'Mexican cypress', 'Cupressaceae', 'Mexico and Central America', 'Named for Portugal, but it comes from Mexico.'],
    ['Cupressus nootkatensis', 'Nootka cypress', 'Cupressaceae', 'Pacific North America', 'One parent of the Leyland cypress.'],
    ['Cupressus torulosa', 'Himalayan cypress', 'Cupressaceae', 'Himalaya', 'Twisted sprays of scale leaves.'],
    ['Cupressus × leylandii', 'Leyland cypress', 'Cupressaceae', 'A garden in Wales', 'A hybrid that arose in a Welsh garden in 1888.'],
    ['Diselma archeri', 'Cheshunt pine', 'Cupressaceae', 'Tasmania', 'A small shrub of the Tasmanian mountains.'],
    ['Fokienia hodginsii', 'Fujian cypress', 'Cupressaceae', 'Southern China, Laos and Vietnam', 'Prized for its scented wood.'],
    ['Halocarpus biformis', 'Pink pine', 'Podocarpaceae', 'New Zealand', 'Needles when young, scale leaves when grown.'],
    ['Halocarpus kirkii', 'Monoao', 'Podocarpaceae', 'New Zealand', 'Rare, in the kauri forests of the north.'],
    ['Juniperus chinensis', 'Chinese juniper', 'Cupressaceae', 'China, Korea and Japan', 'Hundreds of garden and bonsai forms.'],
    ['Juniperus procera', 'African juniper', 'Cupressaceae', 'East Africa and Arabia', 'The tallest of the junipers.'],
    ['Juniperus recurva', 'Drooping juniper', 'Cupressaceae', 'Himalaya', 'Its shoots hang down at the tips.'],
    ['Juniperus scopulorum', 'Rocky Mountain juniper', 'Cupressaceae', 'Rocky Mountains', 'Blue berries on dry rocky slopes.'],
    ['Juniperus squamata', 'Flaky juniper', 'Cupressaceae', 'Himalaya and China', 'Its bark flakes in thin strips.'],
    ['Juniperus virginiana', 'Eastern red cedar', 'Cupressaceae', 'Eastern North America', 'Its wood lined chests to keep moths away.'],
    ['Larix laricina', 'Tamarack', 'Pinaceae', 'Canada and northern USA', 'A larch of bogs right across Canada.'],
    ['Larix occidentalis', 'Western larch', 'Pinaceae', 'Western North America', 'The largest of the larches.'],
    ['Lepidothamnus laxifolius', 'Pygmy pine', 'Podocarpaceae', 'New Zealand', 'The smallest conifer in the world.'],
    ['Microbiota decussata', 'Siberian cypress', 'Cupressaceae', 'Russian Far East', 'A creeping conifer that turns bronze in winter.'],
    ['Microcachrys tetragona', 'Creeping pine', 'Podocarpaceae', 'Tasmania', 'Bright red fleshy cones on a mat of shoots.'],
    ['Nageia nagi', 'Nagi', 'Podocarpaceae', 'Japan and southern China', 'Broad leaves with no midrib; planted at Shinto shrines.'],
    ['Phyllocladus alpinus', 'Mountain toatoa', 'Podocarpaceae', 'New Zealand', 'A shrub of the mountains with leaf-like shoots.'],
    ['Phyllocladus aspleniifolius', 'Celery-top pine', 'Podocarpaceae', 'Tasmania', 'Its flat shoots look like celery leaves.'],
    ['Picea glauca', 'White spruce', 'Pinaceae', 'Canada and Alaska', 'Grows north to the Arctic tree line.'],
    ['Picea jezoensis', 'Yezo spruce', 'Pinaceae', 'Japan and North-East Asia', 'Needles flat, silver beneath.'],
    ['Picea likiangensis', 'Likiang spruce', 'Pinaceae', 'South-western China', 'Its young cones glow red.'],
    ['Picea mariana', 'Black spruce', 'Pinaceae', 'Canada and Alaska', 'Its cones open best after a fire.'],
    ['Picea orientalis', 'Oriental spruce', 'Pinaceae', 'Caucasus and Turkey', 'The shortest needles of any spruce.'],
    ['Picea smithiana', 'Morinda spruce', 'Pinaceae', 'Western Himalaya', 'Long shoots hang from level branches.'],
    ['Pilgerodendron uviferum', 'Guaitecas cypress', 'Cupressaceae', 'Southern Chile and Argentina', 'The southernmost conifer in the world.'],
    ['Pinus armandii', 'Armand pine', 'Pinaceae', 'China and Taiwan', 'Its seeds are eaten as pine nuts.'],
    ['Pinus attenuata', 'Knobcone pine', 'Pinaceae', 'Oregon and California', 'Its cones stay shut on the tree until a fire.'],
    ['Pinus ayacahuite', 'Mexican white pine', 'Pinaceae', 'Mexico and Central America', 'Long cones dripping with resin.'],
    ['Pinus bungeana', 'Lacebark pine', 'Pinaceae', 'China', 'Bark flaking in patches of white, green and grey.'],
    ['Pinus canariensis', 'Canary Island pine', 'Pinaceae', 'Canary Islands', 'Sprouts again from its trunk after a fire.'],
    ['Pinus cembra', 'Swiss stone pine', 'Pinaceae', 'Alps and Carpathians', 'Nutcrackers bury its seeds and plant the next trees.'],
    ['Pinus coulteri', 'Coulter pine', 'Pinaceae', 'California and Baja California', 'The heaviest cones of any pine.'],
    ['Pinus densiflora', 'Japanese red pine', 'Pinaceae', 'Japan, Korea and China', 'Red bark high on its trunk.'],
    ['Pinus elliottii', 'Slash pine', 'Pinaceae', 'South-eastern USA', 'A pine of the wet flatwoods.'],
    ['Pinus gerardiana', 'Chilgoza pine', 'Pinaceae', 'Afghanistan, Pakistan and India', 'Its seeds are the chilgoza nuts.'],
    ['Pinus halepensis', 'Aleppo pine', 'Pinaceae', 'Mediterranean', 'Its resin flavours Greek retsina.'],
    ['Pinus hartwegii', 'Hartweg’s pine', 'Pinaceae', 'Mexico and Central America', 'Grows higher than any other tree in Mexico.'],
    ['Pinus heldreichii', 'Bosnian pine', 'Pinaceae', 'Balkans and southern Italy', 'A tree in Greece was dated at over 1,000 years.'],
    ['Pinus jeffreyi', 'Jeffrey pine', 'Pinaceae', 'California and Oregon', 'Its bark smells of vanilla or butterscotch.'],
    ['Pinus lambertiana', 'Sugar pine', 'Pinaceae', 'Oregon and California', 'The longest cones of any conifer.'],
    ['Pinus mugo', 'Mountain pine', 'Pinaceae', 'Mountains of Europe', 'A low twisted shrub at the tree line.'],
    ['Pinus muricata', 'Bishop pine', 'Pinaceae', 'California and Baja California', 'Its prickly cones cling to the branches for years.'],
    ['Pinus nigra', 'Black pine', 'Pinaceae', 'Southern Europe and Turkey', 'Stiff dark needles in pairs.'],
    ['Pinus palustris', 'Longleaf pine', 'Pinaceae', 'South-eastern USA', 'It stays a grassy tuft for years before it shoots up.'],
    ['Pinus parviflora', 'Japanese white pine', 'Pinaceae', 'Japan', 'Short twisted needles, loved for bonsai.'],
    ['Pinus peuce', 'Macedonian pine', 'Pinaceae', 'Balkans', 'A five-needled pine of the Balkan mountains.'],
    ['Pinus pinaster', 'Maritime pine', 'Pinaceae', 'Western Mediterranean', 'Planted to hold the dunes of the Landes in France.'],
    ['Pinus ponderosa', 'Ponderosa pine', 'Pinaceae', 'Western North America', 'Thick bark in jigsaw plates that shrug off fire.'],
    ['Pinus roxburghii', 'Chir pine', 'Pinaceae', 'Himalaya', 'Long needles in threes, from the Himalayan foothills.'],
    ['Pinus taeda', 'Loblolly pine', 'Pinaceae', 'South-eastern USA', 'The main timber pine of the southern USA.'],
    ['Pinus thunbergii', 'Japanese black pine', 'Pinaceae', 'Japan and Korea', 'A pine of Japanese gardens and bonsai.'],
    ['Pinus torreyana', 'Torrey pine', 'Pinaceae', 'California', 'One of the rarest pines in the United States.'],
    ['Podocarpus elatus', 'Plum pine', 'Podocarpaceae', 'Eastern Australia', 'Its fruit is eaten as bush food.'],
    ['Podocarpus laetus', 'Hall’s tōtara', 'Podocarpaceae', 'New Zealand', 'Thin papery bark that peels in sheets.'],
    ['Podocarpus lawrencei', 'Mountain plum pine', 'Podocarpaceae', 'South-eastern Australia', 'One of the few conifers of the Australian Alps.'],
    ['Podocarpus nivalis', 'Snow tōtara', 'Podocarpaceae', 'New Zealand', 'A low shrub of the mountains.'],
    ['Podocarpus salignus', 'Willowleaf podocarp', 'Podocarpaceae', 'Chile', 'Long drooping leaves, like a willow’s.'],
    ['Prumnopitys andina', 'Lleuque', 'Podocarpaceae', 'Chile and Argentina', 'Its fruit is sweet and edible.'],
    ['Taxodium mucronatum', 'Montezuma cypress', 'Cupressaceae', 'Mexico', 'The Tule tree in Oaxaca has the widest trunk of any tree.'],
    ['Taxus brevifolia', 'Pacific yew', 'Taxaceae', 'Pacific North America', 'Its bark gave the cancer drug taxol.'],
    ['Taxus cuspidata', 'Japanese yew', 'Taxaceae', 'Japan, Korea and Russia', 'Hardy in deep cold.'],
    ['Thuja occidentalis', 'Northern white cedar', 'Cupressaceae', 'Eastern Canada and USA', 'Called arborvitae, the tree of life.'],
    ['Thujopsis dolabrata', 'Hiba', 'Cupressaceae', 'Japan', 'Broad scale leaves marked white beneath.'],
    ['Torreya nucifera', 'Kaya', 'Taxaceae', 'Japan and Korea', 'Its wood makes the finest go boards.'],
    ['Tsuga canadensis', 'Eastern hemlock', 'Pinaceae', 'Eastern North America', 'Threatened across its range by a small introduced insect.'],
    ['Tsuga mertensiana', 'Mountain hemlock', 'Pinaceae', 'Pacific North America', 'Grows at the tree line from Alaska to California.'],
    ['Widdringtonia nodiflora', 'Mountain cypress', 'Cupressaceae', 'Southern Africa', 'Sprouts again from its base after fire.'],
    ['Xanthocyparis vietnamensis', 'Vietnamese golden cypress', 'Cupressaceae', 'Northern Vietnam', 'Unknown to science until 1999.']
  ];
  T.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
  var D = document, $ = function (s) { return D.querySelector(s); };
  var get = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  var put = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* this visit */ } };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var SAY = {}, say = function (t) { return SAY[t] || t; };
  var GOT = get('da.conifers.v1', {}), MINE = get('da.conifers.mine.v1', []), SHOW = 'all', Q = '', OPEN = null;
  if (!GOT || typeof GOT !== 'object') GOT = {}; if (!Array.isArray(MINE)) MINE = [];
  var db = null, TH = {};
  function store() { return new Promise(function (res) { if (db) return res(db); try { var q = indexedDB.open('novelglobal-conifers', 1); q.onupgradeneeded = function () { q.result.createObjectStore('t', { keyPath: 'l' }); q.result.createObjectStore('p', { keyPath: 'l' }); };
    q.onsuccess = function () { db = q.result; res(db); }; q.onerror = function () { res(null); }; } catch (e) { res(null); } }); }
  function thumbs() { return store().then(function (d) { if (!d) return; return new Promise(function (res) { var c = d.transaction('t').objectStore('t').openCursor(); c.onsuccess = function () { var k = c.result; if (k) { TH[k.value.l] = k.value.th; k.continue(); } else res(); }; c.onerror = function () { res(); }; }); }); }
  function full(l) { return store().then(function (d) { return d ? new Promise(function (res) { var q = d.transaction('p').objectStore('p').get(l); q.onsuccess = function () { res(q.result ? q.result.src : ''); }; q.onerror = function () { res(''); }; }) : ''; }); }
  function shrink(im, n, q) { var s = Math.min(1, n / Math.max(im.naturalWidth, im.naturalHeight)), c = D.createElement('canvas'), w = Math.round(im.naturalWidth * s), h = Math.round(im.naturalHeight * s); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h); return c.toDataURL('image/jpeg', q); }
  function addPhoto(l, f) { var u = URL.createObjectURL(f), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); var src = shrink(im, 1400, 0.82), th = shrink(im, 160, 0.72); TH[l] = th; if (!GOT[l]) { GOT[l] = Date.now(); put('da.conifers.v1', GOT); }
      store().then(function (d) { if (d) try { var t = d.transaction(['t', 'p'], 'readwrite'); t.objectStore('t').put({ l: l, th: th }); t.objectStore('p').put({ l: l, src: src, at: Date.now() }); } catch (e) { /* this visit */ } }); draw(); }; im.src = u; }
  function dropPhoto(l) { delete TH[l]; store().then(function (d) { if (d) try { var t = d.transaction(['t', 'p'], 'readwrite'); t.objectStore('t').delete(l); t.objectStore('p').delete(l); } catch (e) { /* gone for this visit */ } }); draw(); }
  var all = function () { return T.concat(MINE.filter(function (m) { return m && m[0]; }).map(function (m) { return [m[0], m[1] || '', '', '', '', 1]; })); };
  var day = function (t) { return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
  var wiki = function (l) { return 'https://en.wikipedia.org/wiki/' + encodeURIComponent(l.replace(/ /g, '_')); };
  function draw() {
    var L = all(), n = L.filter(function (t) { return GOT[t[0]]; }).length, q = Q.toLowerCase();
    $('#n').textContent = n + '/' + L.length;
    [].forEach.call(D.querySelectorAll('.seg button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.s === SHOW)); b.textContent = say(b.dataset.w); });
    var rows = L.filter(function (t) { var g = !!GOT[t[0]]; return (SHOW === 'all' || (SHOW === 'got') === g) && (!q || (t[0] + ' ' + t[1] + ' ' + t[3]).toLowerCase().indexOf(q) >= 0); });
    $('#list').innerHTML = rows.map(function (t) { var g = GOT[t[0]], o = OPEN === t[0];
      return '<li class="tr' + (g ? ' got' : '') + (o ? ' open' : '') + '" data-l="' + esc(t[0]) + '"><button class="tick" aria-pressed="' + !!g + '" aria-label="' + esc(t[1] || t[0]) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg></button>' +
        '<button class="nm" aria-expanded="' + o + '"><b>' + esc(t[1] || t[0]) + '</b><i>' + esc(t[5] ? '' : t[0]) + '</i>' + (TH[t[0]] ? '<img class="th" src="' + TH[t[0]] + '" alt="">' : '<span>' + esc(t[3]) + '</span>') + '</button>' +
        (o ? '<div class="more">' + (TH[t[0]] ? '<img class="ph" alt="" src="' + TH[t[0]] + '">' : '') + (t[4] ? '<p>' + esc(t[4]) + '</p>' : '') + '<small>' + [t[2], g ? day(g) : ''].filter(Boolean).map(esc).join(' · ') + '</small>' + (t[5] ? '' : '<a href="' + wiki(t[0]) + '" target="_blank" rel="noopener">WIKIPEDIA ↗</a>') + '<div class="acts"><label class="pk">' + esc(say('PHOTO')) + '<input type="file" accept="image/*" hidden></label>' + (TH[t[0]] ? '<button class="dl" type="button">' + esc(say('DELETE')) + '</button>' : '') + '</div></div>' : '') + '</li>'; }).join('');
  }
  $('#list').addEventListener('change', function (e) { var i = e.target.closest('.pk input'), li = i && i.closest('.tr'); if (li && i.files && i.files[0]) addPhoto(li.dataset.l, i.files[0]); });
  var drawn = draw; draw = function () { drawn(); var ph = OPEN && TH[OPEN] && D.querySelector('.open .ph'); if (ph) full(OPEN).then(function (u) { if (u && ph.isConnected) ph.src = u; }); };
  $('#list').addEventListener('click', function (e) { var li = e.target.closest('.tr'); if (!li) return; var l = li.dataset.l;
    var dl = e.target.closest('.dl'); if (dl) { if (dl.dataset.sure !== '1') { dl.dataset.sure = '1'; dl.textContent = say('DELETE') + '?'; return; } dropPhoto(l); return; }
    if (e.target.closest('.tick')) { if (GOT[l]) delete GOT[l]; else { GOT[l] = Date.now(); if (navigator.vibrate) navigator.vibrate(8); } put('da.conifers.v1', GOT); draw(); return; }
    if (e.target.closest('.nm')) { OPEN = OPEN === l ? null : l; draw(); } });
  $('.seg').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; SHOW = b.dataset.s; draw(); });
  $('#q').addEventListener('input', function () { Q = this.value.trim(); draw(); });
  /* a tree not on the list: its name, kept here beside the rest */
  $('#add').addEventListener('click', function () { var f = $('#addf'); f.hidden = !f.hidden; if (!f.hidden) f.querySelector('input').focus(); });
  $('#addf').addEventListener('submit', function (e) { e.preventDefault(); var v = this.querySelector('input').value.trim().slice(0, 60); if (!v) return;
    if (!all().some(function (t) { return t[0].toLowerCase() === v.toLowerCase(); })) { MINE.push([v]); put('da.conifers.mine.v1', MINE); }
    this.querySelector('input').value = ''; this.hidden = true; OPEN = v; draw(); });
  draw(); thumbs().then(draw);
  fetch('/api/settings', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { try { SAY = j.say ? JSON.parse(j.say) || {} : {}; } catch (e) { SAY = {}; } $('#q').placeholder = say('FIND'); $('#add').textContent = say('ADD'); draw(); }).catch(function () {});
})();
