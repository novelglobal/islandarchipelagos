/* CONIFER LIST (/conifers): every conifer species, to walk a pinetum and tick off, each with where it comes from, one thing to know and a link.
   Each tree met is recorded where it stands (GPS, or placed on the map), with its sign's number, photographs each marked with what they show
   and a note; the map draws the ground around it from OpenStreetMap and the height of the land; EXPORT gives all of it back as one .zip.
   Works with no signal: the list is here, everything met is kept on this phone (da.conifers.v1, .mine.v1, .rec.v1, photographs in IndexedDB).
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
  /* the rest of the world's conifers, names only, by family and genus (after Farjon's world checklist) */
  var W = 'Pinaceae|Abies alba amabilis balsamea beshanzuensis borisii-regis bracteata cephalonica chengii chensiensis cilicica colimensis concolor delavayi densa durangensis equi-trojani ernestii fabri fanjingshanensis fargesii firma flinckii forrestii fraseri georgei grandis guatemalensis hickelii hidalgensis holophylla homolepis kawakamii koreana lasiocarpa lowiana magnifica mariesii marocana nebrodensis nephrolepis nordmanniana numidica nukiangensis pindrow pinsapo procera recurvata religiosa sachalinensis semenovii sibirica spectabilis squamata veitchii vejarii yuanbaoshanensis ziyuanensis\nPinaceae|Cathaya argyrophylla\nPinaceae|Cedrus atlantica brevifolia deodara libani\nPinaceae|Keteleeria davidiana evelyniana fortunei\nPinaceae|Larix decidua gmelinii griffithii kaempferi laricina lyallii mastersiana occidentalis olgensis potaninii principis-rupprechtii sibirica speciosa ×marschlinsii\nPinaceae|Nothotsuga longibracteata\nPinaceae|Picea abies alcoquiana asperata aurantiaca brachytyla breweriana chihuahuana crassifolia engelmannii farreri glauca glehnii jezoensis koraiensis koyamae likiangensis mariana martinezii maximowiczii meyeri morrisonicola neoveitchii obovata omorika orientalis pungens purpurea retroflexa rubens schrenkiana sitchensis smithiana spinulosa torano wilsonii\nPinaceae|Pinus albicaulis amamiana aristata arizonica armandii attenuata ayacahuite balfouriana banksiana bhutanica brutia bungeana canariensis caribaea cembra cembroides chiapensis clausa contorta cooperi coulteri cubensis culminicola dabeshanensis dalatensis densata densiflora devoniana discolor douglasiana durangensis echinata edulis elliottii engelmannii estevezii fenzeliana flexilis gerardiana glabra greggii halepensis hartwegii heldreichii herrerae hwangshanensis jaliscana jeffreyi johannis kesiya koraiensis krempfii kwangtungensis lambertiana latteri lawsonii leiophylla longaeva luchuensis lumholtzii massoniana maximartinezii maximinoi merkusii monophylla montezumae monticola morrisonicola mugo muricata nelsonii nigra occidentalis oocarpa orizabensis palustris parviflora patula peuce pinaster pinceana pinea ponderosa praetermissa pringlei pseudostrobus pumila pungens quadrifolia radiata remota resinosa rigida roxburghii rzedowskii sabiniana serotina sibirica squamata strobiformis strobus sylvestris tabuliformis taeda taiwanensis tecunumanii teocote thunbergii torreyana tropicalis uncinata virginiana wallichiana wangii washoensis yecorensis yunnanensis\nPinaceae|Pseudolarix amabilis\nPinaceae|Pseudotsuga forrestii japonica macrocarpa menziesii sinensis\nPinaceae|Tsuga canadensis caroliniana chinensis diversifolia dumosa forrestii heterophylla mertensiana sieboldii ulleungensis\nCupressaceae|Actinostrobus acuminatus arenarius pyramidalis\nCupressaceae|Athrotaxis cupressoides laxifolia selaginoides\nCupressaceae|Austrocedrus chilensis\nCupressaceae|Callitris baileyi canescens columellaris drummondii endlicheri glaucophylla intratropica macleayana monticola muelleri neocaledonica oblonga preissii rhomboidea roei sulcata verrucosa\nCupressaceae|Calocedrus decurrens formosana macrolepis rupestris\nCupressaceae|Chamaecyparis formosensis lawsoniana obtusa pisifera thyoides\nCupressaceae|Cryptomeria japonica\nCupressaceae|Cunninghamia konishii lanceolata\nCupressaceae|Cupressus abramsiana arizonica atlantica austrotibetica bakeri cashmeriana chengiana duclouxiana dupreziana forbesii funebris gigantea glabra goveniana guadalupensis jiangeensis lusitanica macnabiana macrocarpa montana nevadensis nootkatensis pygmaea sargentii sempervirens stephensonii tonkinensis torulosa ×leylandii\nCupressaceae|Diselma archeri\nCupressaceae|Fitzroya cupressoides\nCupressaceae|Fokienia hodginsii\nCupressaceae|Glyptostrobus pensilis\nCupressaceae|Juniperus ashei barbadensis bermudiana blancoi brevifolia californica cedrus chinensis coahuilensis comitana communis conferta convallium deppeana drupacea durangensis excelsa flaccida foetidissima formosana gamboana gracilior grandis horizontalis indica jaliscana komarovii macrocarpa monosperma monticola occidentalis osteosperma oxycedrus phoenicea pinchotii polycarpos procera procumbens przewalskii pseudosabina recurva rigida sabina saltillensis saltuaria saxicola scopulorum semiglobosa seravschanica squamata standleyi taxifolia thurifera tibetica virginiana\nCupressaceae|Libocedrus austrocaledonica bidwillii chevalieri plumosa yateensis\nCupressaceae|Metasequoia glyptostroboides\nCupressaceae|Microbiota decussata\nCupressaceae|Neocallitropsis pancheri\nCupressaceae|Papuacedrus papuana\nCupressaceae|Pilgerodendron uviferum\nCupressaceae|Platycladus orientalis\nCupressaceae|Sequoia sempervirens\nCupressaceae|Sequoiadendron giganteum\nCupressaceae|Taiwania cryptomerioides\nCupressaceae|Taxodium distichum mucronatum\nCupressaceae|Tetraclinis articulata\nCupressaceae|Thuja koraiensis occidentalis plicata standishii sutchuenensis\nCupressaceae|Thujopsis dolabrata\nCupressaceae|Widdringtonia cedarbergensis nodiflora schwarzii whytei\nSciadopityaceae|Sciadopitys verticillata\nAraucariaceae|Agathis atropurpurea australis borneensis corbassonii dammara endertii flavescens kinabaluensis labillardieri lanceolata lenticula macrophylla microstachya montana moorei orbicula ovata robusta silbae\nAraucariaceae|Araucaria angustifolia araucana bernieri bidwillii biramulata columnaris cunninghamii goroensis heterophylla humboldtensis hunsteinii laubenfelsii luxurians montana muelleri nemorosa rulei schmidii scopulorum subulata\nAraucariaceae|Wollemia nobilis\nPodocarpaceae|Acmopyle pancheri sahniana\nPodocarpaceae|Afrocarpus falcatus gracilior mannii usambarensis\nPodocarpaceae|Dacrycarpus cinctus compactus cumingii dacrydioides expansus imbricatus kinabaluensis steupii vieillardii\nPodocarpaceae|Dacrydium araucarioides balansae beccarii cupressinum elatum guillauminii lycopodioides nausoriense nidulum novo-guineense pectinatum xanthandrum\nPodocarpaceae|Falcatifolium falciforme taxoides\nPodocarpaceae|Halocarpus bidwillii biformis kirkii\nPodocarpaceae|Lagarostrobos franklinii\nPodocarpaceae|Lepidothamnus fonkii intermedius laxifolius\nPodocarpaceae|Manoao colensoi\nPodocarpaceae|Microcachrys tetragona\nPodocarpaceae|Nageia fleuryi nagi wallichiana\nPodocarpaceae|Parasitaxus usta\nPodocarpaceae|Pherosphaera fitzgeraldii hookeriana\nPodocarpaceae|Phyllocladus alpinus aspleniifolius hypophyllus toatoa trichomanoides\nPodocarpaceae|Podocarpus acutifolius alpinus chinensis costalis cunninghamii drouynianus elatus elongatus glaucus gnidioides grayae guatemalensis henkelii lambertii laetus lawrencei latifolius macrophyllus matudae milanjianus nakaii neriifolius nivalis nubigenus oleifolius parlatorei polystachyus rumphii salignus sellowii smithii spinulosus totara\nPodocarpaceae|Prumnopitys andina ferruginea ferruginoides harmsiana ladei montana standleyi taxifolia\nPodocarpaceae|Retrophyllum comptonii minus rospigliosii vitiense\nPodocarpaceae|Saxegothaea conspicua\nPodocarpaceae|Sundacarpus amarus\nTaxaceae|Amentotaxus argotaenia formosana yunnanensis\nTaxaceae|Austrotaxus spicata\nTaxaceae|Cephalotaxus fortunei griffithii hainanensis harringtonii oliveri sinensis\nTaxaceae|Pseudotaxus chienii\nTaxaceae|Taxus baccata brevifolia canadensis chinensis contorta cuspidata floridana fuana globosa mairei sumatrana wallichiana ×media\nTaxaceae|Torreya californica fargesii grandis jackii nucifera taxifolia';
  /* older names still on signs, each to the name it is now */
  var SYN = 'Chamaecyparis nootkatensis=Cupressus nootkatensis;Callitropsis nootkatensis=Cupressus nootkatensis;Xanthocyparis nootkatensis=Cupressus nootkatensis;Cupressus vietnamensis=Xanthocyparis vietnamensis;Hesperocyparis macrocarpa=Cupressus macrocarpa;Hesperocyparis arizonica=Cupressus arizonica;Hesperocyparis glabra=Cupressus glabra;Hesperocyparis lusitanica=Cupressus lusitanica;Hesperocyparis benthamii=Cupressus lusitanica;Cupressus benthamii=Cupressus lusitanica;Hesperocyparis goveniana=Cupressus goveniana;Hesperocyparis guadalupensis=Cupressus guadalupensis;Hesperocyparis forbesii=Cupressus forbesii;Hesperocyparis sargentii=Cupressus sargentii;Hesperocyparis macnabiana=Cupressus macnabiana;Hesperocyparis bakeri=Cupressus bakeri;Hesperocyparis pygmaea=Cupressus pygmaea;Hesperocyparis stephensonii=Cupressus stephensonii;Hesperocyparis montana=Cupressus montana;Hesperocyparis nevadensis=Cupressus nevadensis;Hesperocyparis abramsiana=Cupressus abramsiana;Cupressus lindleyi=Cupressus lusitanica;Cupressus himalaica=Cupressus torulosa;Cupressus corneyana=Cupressus torulosa;Cupressus whitleyana=Cupressus sempervirens;Cupressus horizontalis=Cupressus sempervirens;Cupressocyparis leylandii=Cupressus × leylandii;× Cupressocyparis leylandii=Cupressus × leylandii;Libocedrus decurrens=Calocedrus decurrens;Libocedrus chilensis=Austrocedrus chilensis;Libocedrus formosana=Calocedrus formosana;Libocedrus macrolepis=Calocedrus macrolepis;Libocedrus doniana=Libocedrus plumosa;Libocedrus uvifera=Pilgerodendron uviferum;Heyderia decurrens=Calocedrus decurrens;Thuja orientalis=Platycladus orientalis;Biota orientalis=Platycladus orientalis;Thuja lobbii=Thuja plicata;Thuja gigantea=Thuja plicata;Thuja japonica=Thuja standishii;Thuya plicata=Thuja plicata;Thuya occidentalis=Thuja occidentalis;Thujopsis dolobrata=Thujopsis dolabrata;Retinispora pisifera=Chamaecyparis pisifera;Retinospora obtusa=Chamaecyparis obtusa;Chamaecyparis taiwanensis=Chamaecyparis obtusa;Cupressus lawsoniana=Chamaecyparis lawsoniana;Cupressus obtusa=Chamaecyparis obtusa;Cupressus pisifera=Chamaecyparis pisifera;Cupressus formosensis=Chamaecyparis formosensis;Cupressus thyoides=Chamaecyparis thyoides;Sequoia gigantea=Sequoiadendron giganteum;Wellingtonia gigantea=Sequoiadendron giganteum;Sequoia wellingtonia=Sequoiadendron giganteum;Taxodium ascendens=Taxodium distichum;Taxodium mexicanum=Taxodium mucronatum;Glyptostrobus lineatus=Glyptostrobus pensilis;Cunninghamia sinensis=Cunninghamia lanceolata;Arthrotaxis selaginoides=Athrotaxis selaginoides;Arthrotaxis cupressoides=Athrotaxis cupressoides;Arthrotaxis laxifolia=Athrotaxis laxifolia;Fitzroya patagonica=Fitzroya cupressoides;Widdringtonia juniperoides=Widdringtonia cedarbergensis;Widdringtonia cupressoides=Widdringtonia nodiflora;Callitris robusta=Callitris preissii;Callitris cupressiformis=Callitris rhomboidea;Callitris calcarata=Callitris endlicheri;Callitris glauca=Callitris glaucophylla;Callitris hugelii=Callitris glaucophylla;Frenela rhomboidea=Callitris rhomboidea;Juniperus virginiana var. scopulorum=Juniperus scopulorum;Juniperus lucayana=Juniperus barbadensis;Juniperus silicicola=Juniperus virginiana;Juniperus mexicana=Juniperus ashei;Juniperus utahensis=Juniperus osteosperma;Juniperus pachyphlaea=Juniperus deppeana;Juniperus wallichiana=Juniperus indica;Juniperus coxii=Juniperus recurva;Juniperus sphaerica=Juniperus chinensis;Sabina chinensis=Juniperus chinensis;Sabina vulgaris=Juniperus sabina;Microbiota decusata=Microbiota decussata;Abies pectinata=Abies alba;Abies picea=Abies alba;Abies nobilis=Abies procera;Abies webbiana=Abies spectabilis;Abies brachyphylla=Abies homolepis;Abies insignis=Abies nordmanniana;Abies bornmuelleriana=Abies nordmanniana;Abies arizonica=Abies lasiocarpa;Abies subalpina=Abies lasiocarpa;Abies venusta=Abies bracteata;Abies baborensis=Abies numidica;Abies mexicana=Abies vejarii;Abies douglasii=Pseudotsuga menziesii;Pseudotsuga douglasii=Pseudotsuga menziesii;Pseudotsuga taxifolia=Pseudotsuga menziesii;Pseudotsuga glauca=Pseudotsuga menziesii;Pseudotsuga wilsoniana=Pseudotsuga sinensis;Pseudolarix kaempferi=Pseudolarix amabilis;Pseudolarix fortunei=Pseudolarix amabilis;Picea excelsa=Picea abies;Picea morinda=Picea smithiana;Picea alba=Picea glauca;Picea canadensis=Picea glauca;Picea nigra=Picea mariana;Picea polita=Picea torano;Picea ajanensis=Picea jezoensis;Picea bicolor=Picea alcoquiana;Picea montigena=Picea likiangensis;Picea balfouriana=Picea likiangensis;Tsuga albertiana=Tsuga heterophylla;Tsuga hookeriana=Tsuga mertensiana;Tsuga yunnanensis=Tsuga dumosa;Tsuga longibracteata=Nothotsuga longibracteata;Larix europaea=Larix decidua;Larix leptolepis=Larix kaempferi;Larix dahurica=Larix gmelinii;Larix americana=Larix laricina;Larix russica=Larix sibirica;Larix × eurolepis=Larix × marschlinsii;Larix eurolepis=Larix × marschlinsii;Larix x eurolepis=Larix × marschlinsii;Cedrus libanotica=Cedrus libani;Cedrus libanensis=Cedrus libani;Cedrus atlantica glauca=Cedrus atlantica;Keteleeria fabri=Keteleeria fortunei;Pinus insignis=Pinus radiata;Pinus laricio=Pinus nigra;Pinus austriaca=Pinus nigra;Pinus nigra var. maritima=Pinus nigra;Pinus maritima=Pinus pinaster;Pinus excelsa=Pinus wallichiana;Pinus griffithii=Pinus wallichiana;Pinus khasya=Pinus kesiya;Pinus insularis=Pinus kesiya;Pinus longifolia=Pinus roxburghii;Pinus montana=Pinus mugo;Pinus mughus=Pinus mugo;Pinus leucodermis=Pinus heldreichii;Pinus eldarica=Pinus brutia;Pinus tabulaeformis=Pinus tabuliformis;Pinus chihuahuana=Pinus leiophylla;Pinus murrayana=Pinus contorta;Pinus ayacahuite var. veitchii=Pinus ayacahuite;Pinus reflexa=Pinus strobiformis;Pinus michoacana=Pinus devoniana;Pinus rudis=Pinus hartwegii;Pinus apulcensis=Pinus pseudostrobus;Pinus oaxacana=Pinus pseudostrobus;Pinus hondurensis=Pinus caribaea;Pinus pentaphylla=Pinus parviflora;Pinus himekomatsu=Pinus parviflora;Pinus sinensis=Pinus tabuliformis;Pinus funebris=Pinus densiflora;Pinus mercusii=Pinus merkusii;Pinus cembra var. sibirica=Pinus sibirica;Pinus halepensis var. brutia=Pinus brutia;Pinus pityusa=Pinus brutia;Pinus stankewiczii=Pinus brutia;Pinus aristata var. longaeva=Pinus longaeva;Pinus cembroides var. edulis=Pinus edulis;Pinus parryana=Pinus quadrifolia;Pinus pseudostrobus var. apulcensis=Pinus pseudostrobus;Pinus oocarpa var. ochoterenae=Pinus oocarpa;Pinus patula var. longipedunculata=Pinus patula;Pinus montezumae var. lindleyi=Pinus montezumae;Pinus russelliana=Pinus montezumae;Pinus lindleyana=Pinus montezumae;Pinus tenuifolia=Pinus maximinoi;Pinus ponderosa var. jeffreyi=Pinus jeffreyi;Pinus benthamiana=Pinus ponderosa;Pinus scopulorum=Pinus ponderosa;Pinus muricata var. borealis=Pinus muricata;Pinus remorata=Pinus muricata;Pinus radiata var. binata=Pinus radiata;Araucaria imbricata=Araucaria araucana;Araucaria excelsa=Araucaria heterophylla;Araucaria brasiliana=Araucaria angustifolia;Araucaria cookii=Araucaria columnaris;Agathis alba=Agathis dammara;Agathis loranthifolia=Agathis dammara;Agathis palmerstonii=Agathis robusta;Agathis brownii=Agathis robusta;Dammara australis=Agathis australis;Podocarpus dacrydioides=Dacrycarpus dacrydioides;Podocarpus ferrugineus=Prumnopitys ferruginea;Podocarpus spicatus=Prumnopitys taxifolia;Podocarpus andinus=Prumnopitys andina;Podocarpus hallii=Podocarpus cunninghamii;Podocarpus totara var. hallii=Podocarpus cunninghamii;Podocarpus nagi=Nageia nagi;Podocarpus falcatus=Afrocarpus falcatus;Podocarpus gracilior=Afrocarpus gracilior;Podocarpus usambarensis=Afrocarpus usambarensis;Podocarpus amarus=Sundacarpus amarus;Podocarpus imbricatus=Dacrycarpus imbricatus;Podocarpus vitiensis=Retrophyllum vitiense;Podocarpus minor=Retrophyllum minus;Podocarpus rospigliosii=Retrophyllum rospigliosii;Podocarpus chilinus=Podocarpus salignus;Podocarpus montanus=Prumnopitys montana;Podocarpus utilior=Prumnopitys montana;Podocarpus ferruginoides=Prumnopitys ferruginoides;Podocarpus macrophyllus var. maki=Podocarpus macrophyllus;Podocarpus andina=Prumnopitys andina;Pectinopitys ferruginea=Prumnopitys ferruginea;Pectinopitys taxifolia=Prumnopitys taxifolia;Pectinopitys andina=Prumnopitys andina;Pectinopitys montana=Prumnopitys montana;Pectinopitys ferruginoides=Prumnopitys ferruginoides;Pectinopitys ladei=Prumnopitys ladei;Pectinopitys standleyi=Prumnopitys standleyi;Pectinopitys harmsiana=Prumnopitys harmsiana;Stachycarpus andina=Prumnopitys andina;Dacrydium franklinii=Lagarostrobos franklinii;Dacrydium bidwillii=Halocarpus bidwillii;Dacrydium biforme=Halocarpus biformis;Dacrydium kirkii=Halocarpus kirkii;Dacrydium colensoi=Manoao colensoi;Dacrydium laxifolium=Lepidothamnus laxifolius;Dacrydium intermedium=Lepidothamnus intermedius;Dacrydium fonkii=Lepidothamnus fonkii;Dacrydium taxoides=Falcatifolium taxoides;Lagarostrobos colensoi=Manoao colensoi;Microstrobos fitzgeraldii=Pherosphaera fitzgeraldii;Microstrobos niphophilus=Pherosphaera hookeriana;Phyllocladus glaucus=Phyllocladus toatoa;Phyllocladus rhomboidalis=Phyllocladus aspleniifolius;Cephalotaxus drupacea=Cephalotaxus harringtonii;Cephalotaxus pedunculata=Cephalotaxus harringtonii;Torreya myristica=Torreya californica;Tumion californicum=Torreya californica;Taxus media=Taxus × media;Taxus x media=Taxus × media;Taxus baccata fastigiata=Taxus baccata;Sciadopitys verticilata=Sciadopitys verticillata';
  (function () { var seen = {}; T.forEach(function (t) { seen[t[0]] = 1; });
    W.split('\n').forEach(function (ln) { var p = ln.split('|'), w = p[1].split(' '); w.slice(1).forEach(function (s) { var l = w[0] + ' ' + s.replace('×', '× '); if (!seen[l]) { seen[l] = 1; T.push([l, '', p[0], '', '']); } }); }); })();
  var ALSO = {}; SYN.split(';').forEach(function (x) { var q = x.split('='); (ALSO[q[1]] = ALSO[q[1]] || []).push(q[0]); });
  T.sort(function (a, b) { return a[0] < b[0] ? -1 : 1; });
  var D = document, $ = function (s) { return D.querySelector(s); };
  var get = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  var put = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* this visit */ } };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var SAY = {}, say = function (t) { return SAY[t] || t; };
  var GOT = get('da.conifers.v1', {}), MINE = get('da.conifers.mine.v1', []), SHOW = 'all', Q = '', OPEN = null;
  if (!GOT || typeof GOT !== 'object') GOT = {}; if (!Array.isArray(MINE)) MINE = [];
  /* each tree met: its name, the number on its sign, where it stands (GPS, or placed on the map), its photographs each with what they show, a note */
  var REC = get('da.conifers.rec.v1', []); if (!Array.isArray(REC)) REC = [];
  var TAGS = ['SIGN', 'TREE', 'CONES', 'LEAVES', 'BARK', 'SITE', 'OTHER'];
  var saveRec = function () { put('da.conifers.rec.v1', REC); };
  var recOf = function (id) { return REC.filter(function (r) { return r.id === id; })[0]; };
  var recsFor = function (l) { return REC.filter(function (r) { return r.l === l; }); };
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* kept as the browser sees fit */ }

  /* the photographs, on this phone only: t (a tree's small one), p (its first, whole), f (every photograph of every tree met) */
  var db = null, TH = {}, FT = {};
  function store() { return new Promise(function (res) { if (db) return res(db); try { var q = indexedDB.open('novelglobal-conifers', 2); q.onupgradeneeded = function () { var d = q.result; ['t', 'p'].forEach(function (n) { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'l' }); }); if (!d.objectStoreNames.contains('f')) d.createObjectStore('f', { keyPath: 'id' }); };
    q.onsuccess = function () { db = q.result; res(db); }; q.onerror = function () { res(null); }; } catch (e) { res(null); } }); }
  function each(name, fn) { return store().then(function (d) { if (!d) return; return new Promise(function (res) { try { var c = d.transaction(name).objectStore(name).openCursor(); c.onsuccess = function () { var k = c.result; if (k) { fn(k.value); k.continue(); } else res(); }; c.onerror = function () { res(); }; } catch (e) { res(); } }); }); }
  function one(name, k) { return store().then(function (d) { return d ? new Promise(function (res) { try { var q = d.transaction(name).objectStore(name).get(k); q.onsuccess = function () { res(q.result || null); }; q.onerror = function () { res(null); }; } catch (e) { res(null); } }) : null; }); }
  function keep(name, v) { return store().then(function (d) { if (d) try { d.transaction(name, 'readwrite').objectStore(name).put(v); } catch (e) { /* this visit */ } }); }
  function drop(name, k) { return store().then(function (d) { if (d) try { d.transaction(name, 'readwrite').objectStore(name).delete(k); } catch (e) { /* this visit */ } }); }
  function thumbs() { return each('t', function (v) { TH[v.l] = v.th; }); }
  function full(l) { return one('p', l).then(function (v) { return v ? v.src : ''; }); }
  function shrink(im, n, q) { var s = Math.min(1, n / Math.max(im.naturalWidth, im.naturalHeight)), c = D.createElement('canvas'), w = Math.round(im.naturalWidth * s), h = Math.round(im.naturalHeight * s); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h); return c.toDataURL('image/jpeg', q); }
  /* where a photograph was taken, if the phone wrote it in (EXIF GPS) */
  function exifAt(buf) { try { var v = new DataView(buf), o = 2; if (v.getUint16(0) !== 0xFFD8) return null;
      while (o < v.byteLength - 4) { var m = v.getUint16(o), n = v.getUint16(o + 2); if (m === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) { var b = o + 10, le = v.getUint16(b) === 0x4949, u16 = function (p) { return v.getUint16(p, le); }, u32 = function (p) { return v.getUint32(p, le); };
          var ifd = function (p, want) { var c = u16(b + p), r = {}; for (var i = 0; i < c; i++) { var e = b + p + 2 + i * 12, tg = u16(e); if (want.indexOf(tg) >= 0) r[tg] = e; } return r; };
          var g = ifd(u32(b + 4), [0x8825])[0x8825]; if (!g) return null; var G2 = ifd(u32(g + 8), [1, 2, 3, 4]);
          var rat = function (e) { var p = b + u32(e + 8), x = []; for (var i = 0; i < 3; i++) x.push(u32(p + i * 8) / (u32(p + i * 8 + 4) || 1)); return x[0] + x[1] / 60 + x[2] / 3600; };
          if (!G2[2] || !G2[4]) return null; var la = rat(G2[2]), lo = rat(G2[4]); if (G2[1] && String.fromCharCode(v.getUint8(G2[1] + 8)) === 'S') la = -la; if (G2[3] && String.fromCharCode(v.getUint8(G2[3] + 8)) === 'W') lo = -lo;
          return Math.abs(la) <= 90 && Math.abs(lo) <= 180 && (la || lo) ? { lat: la, lon: lo } : null; }
        if ((m & 0xFF00) !== 0xFF00) return null; o += 2 + n; } } catch (e) { /* no place in it */ } return null; }
  function readPhoto(f) { return new Promise(function (res) { var u = URL.createObjectURL(f), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); var o = { src: shrink(im, 1600, 0.8), th: shrink(im, 200, 0.72) };
      if (f.slice && f.arrayBuffer) f.slice(0, 262144).arrayBuffer().then(function (b) { o.at = exifAt(b); res(o); }, function () { res(o); }); else res(o); }; im.onerror = function () { URL.revokeObjectURL(u); res(null); }; im.src = u; }); }
  function speciesThumb(l, o) { if (TH[l]) return; TH[l] = o.th; keep('t', { l: l, th: o.th }); keep('p', { l: l, src: o.src, at: Date.now() }); }
  function dropPhoto(l) { delete TH[l]; drop('t', l); drop('p', l); draw(); }
  function addPhotos(r, files) { return [].reduce.call(files, function (p, f) { return p.then(function () { return readPhoto(f).then(function (o) { if (!o) return; var id = uid(), n = (r.ph || []).length;
      r.ph = (r.ph || []).concat([{ id: id, tag: TAGS[Math.min(n, TAGS.length - 1)] }]); FT[id] = o.th; keep('f', { id: id, src: o.src, th: o.th, at: Date.now() });
      if (o.at && (r.lat == null || (r.src !== 'map' && r.acc > 30))) { r.lat = o.at.lat; r.lon = o.at.lon; r.acc = null; r.src = 'photo'; }
      if (r.l) speciesThumb(r.l, o); r.ed = Date.now(); saveRec(); }); }); }, Promise.resolve()).then(function () { drawSheet(); draw(); }); }

  /* ───────── finding a name: any word of it, the common name, where it comes from, an older name on a sign, a sign's number, a letter out ───────── */
  var norm = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/×/g, ' ').replace(/\b(x|var|subsp|ssp|f|cv)\b\.?/g, ' ').replace(/[^a-z0-9-]+/g, ' ').trim(); };
  function near(a, b, k) { if (Math.abs(a.length - b.length) > k) return false; var p = [], i, j; for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) { var c = [i], lo = i; for (j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (c[j] < lo) lo = c[j]; } if (lo > k) return false; p = c; } return p[b.length] <= k; }
  /* 2: every word starts a word of it (or is in a sign's number); 1: some only a letter or two out; 0: not it */
  function score(q, hay) { var hw = hay.split(' '), sc = 2; q.split(' ').every(function (w) { if (!w) return true; var k = w.length >= 8 ? 2 : w.length >= 5 ? 1 : 0;
      if (hw.some(function (h) { return h.indexOf(w) === 0 || (/^\d+$/.test(w) && h.indexOf(w) >= 0); })) return true;
      if (k && !/^\d+$/.test(w) && hw.some(function (h) { return near(w, h, k) || (h.length > w.length && near(w, h.slice(0, w.length), k)); })) { sc = 1; return true; } sc = 0; return false; }); return sc; }
  var hits = function (q, hay) { return score(q, hay) > 0; };
  /* the rows a search finds: those it starts exactly when there are any, else those a letter or two out */
  function pick(L, q) { if (!q) return L; var s2 = [], s1 = []; L.forEach(function (t) { var s = score(q, hay(t)); if (s === 2) s2.push(t); else if (s === 1) s1.push(t); }); return s2.length ? s2 : s1; }
  var HAY = {}; function hay(t) { var l = t[0]; return (HAY[l] || (HAY[l] = norm([l, t[1], t[2], t[3]].concat(ALSO[l] || []).join(' ')))) + ' ' + recsFor(l).map(function (r) { return r.no || ''; }).join(' '); }
  var also = function (t, q) { var a = ALSO[t[0]]; if (!a || !q) return ''; var m = a.filter(function (s) { return hits(q, norm(s)) && !hits(q, norm(t[0] + ' ' + t[1])); })[0]; return m ? '= ' + m : ''; };

  var all = function () { var have = {}; T.forEach(function (t) { have[t[0]] = 1; }); var x = T.concat(MINE.filter(function (m) { return m && m[0]; }).map(function (m) { return [m[0], m[1] || '', '', '', '', 1]; }));
    REC.forEach(function (r) { if (r.l && !have[r.l] && !MINE.some(function (m) { return m[0] === r.l; })) { have[r.l] = 1; x.push([r.l, '', '', '', '', 1]); } }); return x; };
  var day = function (t) { return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
  var wiki = function (l) { return 'https://en.wikipedia.org/wiki/' + encodeURIComponent(l.replace(/ /g, '_')); };
  var acc = function (r) { return r.src === 'map' ? say('PLACED') : r.lat == null ? say('NO GPS') : r.acc == null ? say('GPS') : '± ' + Math.round(r.acc) + ' M'; };
  function draw() {
    var L = all(), n = L.filter(function (t) { return GOT[t[0]]; }).length, q = norm(Q);
    $('#n').textContent = n + '/' + L.length;
    [].forEach.call(D.querySelectorAll('.seg button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.s === SHOW)); b.textContent = say(b.dataset.w); });
    var rows = pick(L.filter(function (t) { var g = !!GOT[t[0]]; return SHOW === 'all' || (SHOW === 'got') === g; }), q);
    $('#list').innerHTML = rows.map(function (t) { var g = GOT[t[0]], o = OPEN === t[0], rs = o ? recsFor(t[0]) : [], al = also(t, q);
      return '<li class="tr' + (g ? ' got' : '') + (o ? ' open' : '') + '" data-l="' + esc(t[0]) + '"><button class="tick" aria-pressed="' + !!g + '" aria-label="' + esc(t[1] || t[0]) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg></button>' +
        '<button class="nm" aria-expanded="' + o + '"><b>' + esc(t[1] || t[0]) + '</b><i>' + esc(al || (t[5] || !t[1] ? '' : t[0])) + '</i>' + (TH[t[0]] ? '<img class="th" src="' + TH[t[0]] + '" alt="">' : '<span>' + esc(t[3]) + '</span>') + '</button>' +
        (o ? '<div class="more">' + (TH[t[0]] ? '<img class="ph" alt="" src="' + TH[t[0]] + '">' : '') + (t[4] ? '<p>' + esc(t[4]) + '</p>' : '') + '<small>' + [t[2], g ? day(g) : ''].filter(Boolean).map(esc).join(' · ') + '</small>' + (t[5] ? '' : '<a href="' + wiki(t[0]) + '" target="_blank" rel="noopener">WIKIPEDIA ↗</a>') +
          rs.map(function (r) { return '<button class="rc" type="button" data-r="' + r.id + '">' + (r.ph || []).slice(0, 4).map(function (p) { return FT[p.id] ? '<img src="' + FT[p.id] + '" alt="">' : ''; }).join('') + '<em>' + esc([r.no ? say('NO.') + ' ' + r.no : '', acc(r)].filter(Boolean).join(' · ')) + '</em></button>'; }).join('') +
          '<div class="acts"><label class="pk">' + esc(say('PHOTO')) + '<input type="file" accept="image/*" multiple hidden></label>' + (TH[t[0]] ? '<button class="dl" type="button">' + esc(say('DELETE')) + '</button>' : '') + '</div></div>' : '') + '</li>'; }).join('');
    if (OPEN) loadFT(recsFor(OPEN));
    $('#out').textContent = say('EXPORT') + (since() ? ' ' + since() : '');
  }
  function loadFT(rs) { var want = []; rs.forEach(function (r) { (r.ph || []).forEach(function (p) { if (!FT[p.id]) want.push(p.id); }); }); if (!want.length) return;
    Promise.all(want.map(function (id) { return one('f', id).then(function (v) { FT[id] = v ? v.th : ''; }); })).then(function () { draw(); drawSheet(); }); }
  $('#list').addEventListener('change', function (e) { var i = e.target.closest('.pk input'), li = i && i.closest('.tr'); if (li && i.files && i.files.length) { var r = newRec(li.dataset.l); addPhotos(r, i.files); openSheet(r.id); } });
  var drawn = draw; draw = function () { drawn(); var ph = OPEN && TH[OPEN] && D.querySelector('.open .ph'); if (ph) full(OPEN).then(function (u) { if (u && ph.isConnected) ph.src = u; }); };
  $('#list').addEventListener('click', function (e) { var li = e.target.closest('.tr'); if (!li) return; var l = li.dataset.l;
    var rc = e.target.closest('.rc'); if (rc) { openSheet(rc.dataset.r); return; }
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

  /* ───────── where a tree stands: the phone's GPS watched while a tree is open or the map is up; a tree keeps its best fix of the first half minute ───────── */
  var G = { w: null, at: null, err: 0, want: 0 };
  function gps(on) { G.want = Math.max(0, G.want + (on ? 1 : -1)); if (G.want && G.w == null && navigator.geolocation) try { G.w = navigator.geolocation.watchPosition(fix, function (e) { G.err = e.code || 1; drawSheet(true); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 60000 }); } catch (e) { G.err = 1; }
    if (!G.want && G.w != null) { try { navigator.geolocation.clearWatch(G.w); } catch (e) { /* stopped */ } G.w = null; } }
  function fix(p) { var c = p.coords; G.err = 0; G.at = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, alt: c.altitude, aacc: c.altitudeAccuracy, t: p.timestamp || Date.now() };
    if (!get('da.conifers.here.v1', null) && c.accuracy < 200) put('da.conifers.here.v1', [c.latitude, c.longitude]);
    var r = CUR && recOf(CUR); if (r && r.gx && Date.now() < r.gx && r.src !== 'map' && (r.lat == null || r.src === 'photo' || c.accuracy <= r.acc)) {
      r.lat = +c.latitude.toFixed(7); r.lon = +c.longitude.toFixed(7); r.acc = Math.round(c.accuracy * 10) / 10; r.alt = c.altitude == null ? null : Math.round(c.altitude * 10) / 10; r.aacc = c.altitudeAccuracy == null ? null : Math.round(c.altitudeAccuracy); r.src = 'gps'; r.gt = G.at.t; r.ed = Date.now();
      if (c.accuracy <= 3) r.gx = 0; saveRec(); }
    drawSheet(true); MAP.dirty = 1; }

  /* ───────── one tree: RECORD opens it with the camera; its photographs each say what they show (tap to change); the number on its sign; a note ───────── */
  var CUR = null;
  function newRec(l) { var r = { id: uid(), l: l || '', no: '', at: Date.now(), ed: Date.now(), ph: [], note: '', gx: Date.now() + 30000 }; REC.push(r); saveRec(); return r; }
  function openSheet(id) { var r = recOf(id); if (!r) return; if (CUR !== id) { if (CUR) closeSheet(true); CUR = id; gps(true); } $('#sh').hidden = false; D.body.classList.add('in'); $('#sp').value = r.l || ''; $('#no').value = r.no || ''; $('#nt').value = r.note || ''; $('#sug').innerHTML = ''; loadFT([r]); drawSheet(); }
  function closeSheet(quiet) { var r = CUR && recOf(CUR); gps(false); CUR = null; $('#sh').hidden = true; D.body.classList.remove('in'); if (r) { r.gx = 0;
      if (!r.l && !r.no && !(r.ph || []).length && !r.note) REC = REC.filter(function (x) { return x !== r; }); else if (r.l) { if (!GOT[r.l]) { GOT[r.l] = r.at; put('da.conifers.v1', GOT); } OPEN = r.l; } saveRec(); }
    if (!quiet) { draw(); MAP.dirty = 1; } }
  function drawSheet(gpsOnly) { var r = CUR && recOf(CUR); if (!r || $('#sh').hidden) return;
    var g = $('#gps'); g.textContent = r.src === 'map' ? say('PLACED') : r.lat == null ? (G.err ? say('NO GPS') : say('GPS') + ' …') : '± ' + Math.round(r.acc == null ? 0 : r.acc) + ' M' + (r.alt != null ? ' · ' + Math.round(r.alt) + ' M UP' : '');
    g.classList.toggle('wait', !!(r.gx && Date.now() < r.gx && r.src !== 'map')); if (gpsOnly) return;
    $('#phs').innerHTML = (r.ph || []).map(function (p, i) { return '<figure data-i="' + i + '">' + (FT[p.id] ? '<img src="' + FT[p.id] + '" alt="">' : '<i></i>') + '<button class="tg" type="button">' + esc(say(p.tag)) + '</button><button class="px" type="button" aria-label="' + esc(say('DELETE')) + '">×</button></figure>'; }).join('') +
      '<label class="pa">+<input type="file" accept="image/*" multiple hidden></label>';
    $('#rdel').textContent = say('DELETE'); }
  function suggest() { var q = norm($('#sp').value); if (q.length < 2) { $('#sug').innerHTML = ''; return; }
    var m = pick(all(), q).slice(0, 6);
    $('#sug').innerHTML = m.map(function (t) { return '<button type="button" data-l="' + esc(t[0]) + '"><b>' + esc(t[0]) + '</b> ' + esc(t[1] || also(t, q)) + '</button>'; }).join(''); }
  $('#sp').addEventListener('input', function () { var r = recOf(CUR); if (r) { r.l = this.value.trim().slice(0, 60); r.ed = Date.now(); saveRec(); } suggest(); });
  $('#sug').addEventListener('click', function (e) { var b = e.target.closest('button'), r = recOf(CUR); if (!b || !r) return; r.l = b.dataset.l; $('#sp').value = r.l; $('#sug').innerHTML = ''; r.ed = Date.now(); saveRec();
    if (r.ph && r.ph[0]) one('f', r.ph[0].id).then(function (v) { if (v) speciesThumb(r.l, v); }); });
  $('#no').addEventListener('input', function () { var r = recOf(CUR); if (r) { r.no = this.value.trim().slice(0, 20); r.ed = Date.now(); saveRec(); } });
  $('#nt').addEventListener('input', function () { var r = recOf(CUR); if (r) { r.note = this.value.slice(0, 600); r.ed = Date.now(); saveRec(); } });
  $('#phs').addEventListener('change', function (e) { var i = e.target.closest('.pa input'), r = recOf(CUR); if (i && r && i.files && i.files.length) addPhotos(r, i.files); });
  $('#phs').addEventListener('click', function (e) { var f = e.target.closest('figure'), r = recOf(CUR); if (!f || !r) return; var p = r.ph[+f.dataset.i]; if (!p) return;
    if (e.target.closest('.tg')) { p.tag = TAGS[(TAGS.indexOf(p.tag) + 1) % TAGS.length]; }
    else if (e.target.closest('.px')) { if (f.dataset.sure !== '1') { f.dataset.sure = '1'; e.target.textContent = '?'; return; } r.ph.splice(+f.dataset.i, 1); drop('f', p.id); }
    else return; r.ed = Date.now(); saveRec(); drawSheet(); });
  $('#gpsr').addEventListener('click', function () { var r = recOf(CUR); if (!r) return; r.src = r.src === 'map' ? 'gps' : r.src; r.acc = r.src === 'gps' ? 9999 : r.acc; r.gx = Date.now() + 30000; if (G.at) fix({ coords: { latitude: G.at.lat, longitude: G.at.lon, accuracy: G.at.acc, altitude: G.at.alt, altitudeAccuracy: G.at.aacc }, timestamp: G.at.t }); drawSheet(); });
  $('#gpsm').addEventListener('click', function () { var r = recOf(CUR); if (!r) return; MAP.place = r.id; $('#sh').hidden = true; showMap(true); });
  $('#shx').addEventListener('click', function () { closeSheet(); });
  $('#shb').addEventListener('click', function () { closeSheet(); });
  /* RECORD stands aside while the list is scrolled or a name typed, and comes back when the hand stops */
  (function () { var t = 0, b = $('#rec'), away = function () { b.classList.add('away'); clearTimeout(t); t = setTimeout(function () { if (D.activeElement !== $('#q')) b.classList.remove('away'); }, 900); };
    window.addEventListener('scroll', away, { passive: true }); $('#q').addEventListener('focus', function () { b.classList.add('away'); }); $('#q').addEventListener('blur', function () { b.classList.remove('away'); }); })();
  $('#rdel').addEventListener('click', function () { var b = this, r = recOf(CUR); if (!r) return; if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = say('DELETE') + '?'; return; } b.dataset.sure = '';
    (r.ph || []).forEach(function (p) { drop('f', p.id); }); REC = REC.filter(function (x) { return x !== r; }); saveRec(); CUR = null; gps(false); $('#sh').hidden = true; D.body.classList.remove('in'); draw(); });
  $('#rec').addEventListener('click', function () { var r = newRec(''); openSheet(r.id); var i = $('#phs .pa input'); if (i) i.click(); });

  /* ───────── the map: the trees met as dots on the ground they stand on (OpenStreetMap's tracks, fences, water and woods; the height of the land
     as contour lines), this phone as a ring; drag, pinch, tap a dot to open it; PLACE puts an open tree where the map is tapped ───────── */
  var HOME0 = [-39.8865, 175.9845], MAP = { s: 0, x: 0, y: 0, dirty: 1, ground: null, elev: null, place: null, view: get('da.conifers.view.v1', 'plan') };
  var centre = function () { var p = REC.filter(function (r) { return r.lat != null; }); if (p.length) return [p.reduce(function (a, r) { return a + r.lat; }, 0) / p.length, p.reduce(function (a, r) { return a + r.lon; }, 0) / p.length]; return get('da.conifers.here.v1', null) || HOME0; };
  var C0 = null, KX = 0, KY = 111320;
  function frame() { C0 = C0 || centre(); KX = 111320 * Math.cos(C0[0] * Math.PI / 180); }
  var toM = function (la, lo) { return [(lo - C0[1]) * KX, (C0[0] - la) * KY]; };
  var toLL = function (x, y) { return [C0[0] - y / KY, C0[1] + x / KX]; };
  function box() { frame(); var t = 0.01, s = Math.floor((C0[0] - 0.007) / t), n = Math.ceil((C0[0] + 0.007) / t), w = Math.floor((C0[1] - 0.009) / t), e = Math.ceil((C0[1] + 0.009) / t); return [s, w, n, e]; }
  function ground() { var b = box(), k = b.join(','), have = get('da.conifers.ground.v1', null); if (have && have.k === k) { MAP.ground = have.e; MAP.dirty = 1; }
    if (have && have.k === k && Date.now() - have.at < 7 * 864e5) return;
    fetch('/api/osm?q=ground&bb=' + b.map(function (v) { return (v * 0.01).toFixed(2); }).join(',')).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (!j || !Array.isArray(j.elements)) return;
      var e = j.elements.map(function (el) { var tg = el.tags || {}; return { t: tg, g: el.geometry ? el.geometry.map(function (p) { return [+p.lat.toFixed(6), +p.lon.toFixed(6)]; }) : el.lat != null ? [[el.lat, el.lon]] : [] }; }).filter(function (x) { return x.g.length; });
      MAP.ground = e; put('da.conifers.ground.v1', { k: k, at: Date.now(), e: e }); MAP.dirty = 1; }).catch(function () {});
    var hv = get('da.conifers.elev.v1', {}), need = []; for (var i = b[0]; i < b[2]; i++) for (var j = b[1]; j < b[3]; j++) if (!hv[i + ',' + j]) need.push(i + ',' + j);
    MAP.elev = hv; need.forEach(function (ij) { fetch('/api/elev?t=' + ij).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (!j || !j.elements || !j.elements[0]) return; hv[ij] = j.elements[0].h; put('da.conifers.elev.v1', hv); MAP.elev = hv; MAP.field = null; MAP.dirty = 1; }).catch(function () {}); }); }
  /* ───────── the lie of the land: heights from the open terrain tiles (in New Zealand, LINZ's 8 m model; through novel.global, kept on this
     phone for the walk), else Open-Meteo's 90 m grid; shown as the land lit from the north-west, with contour lines and their heights ───────── */
  var TT = {}, TZ = 15, TC = 'conifers-terrain-v1';
  function tileXY(la, lo) { var n = 1 << TZ, r = la * Math.PI / 180; return [(lo + 180) / 360 * n, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n]; }
  function terrain() { var b = box().map(function (v) { return v * 0.01; }), a = tileXY(b[2], b[1]), c = tileXY(b[0], b[3]), jobs = [];
    for (var x = Math.floor(a[0]); x <= Math.floor(c[0]); x++) for (var y = Math.floor(a[1]); y <= Math.floor(c[1]); y++) (function (x, y) { var k = x + ',' + y, u = '/api/terrain?z=' + TZ + '&x=' + x + '&y=' + y; if (TT[k]) return;
      jobs.push((typeof caches !== 'undefined' ? caches.open(TC).then(function (cc) { return cc.match(u).then(function (hit) { return hit || fetch(u).then(function (r) { if (r.ok) cc.put(u, r.clone()); return r; }); }); }) : fetch(u)).then(function (r) { return r && r.ok ? r.blob() : null; })
        .then(function (bl) { return bl && createImageBitmap(bl); }).then(function (im) { if (!im) return; var q = D.createElement('canvas'); q.width = 256; q.height = 256; var g = q.getContext('2d'); g.drawImage(im, 0, 0); var px = g.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
          for (var i = 0; i < 65536; i++) h[i] = px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768; TT[k] = h; }).catch(function () {})); })(x, y);
    if (jobs.length) Promise.all(jobs).then(function () { MAP.field = null; MAP.dirty = 1; }); }
  /* the height at a point: the terrain tiles when there, else the 90 m grid */
  function hAt(la, lo) { var p = tileXY(la, lo), tx = Math.floor(p[0]), ty = Math.floor(p[1]), t = TT[tx + ',' + ty];
    if (t) { var fx = Math.min(254.999, Math.max(0, (p[0] - tx) * 256 - 0.5)), fy = Math.min(254.999, Math.max(0, (p[1] - ty) * 256 - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), dx = fx - x0, dy = fy - y0, i = y0 * 256 + x0;
      return (t[i] * (1 - dx) + t[i + 1] * dx) * (1 - dy) + (t[i + 256] * (1 - dx) + t[i + 257] * dx) * dy; }
    var hv = MAP.elev || {}, a = la / 0.01 * 10 - 0.5, c = lo / 0.01 * 10 - 0.5, a0 = Math.floor(a), c0 = Math.floor(c), v = function (aa, cc) { var g = hv[Math.floor(aa / 10) + ',' + Math.floor(cc / 10)]; return g ? g[(((aa % 10) + 10) % 10) * 10 + (((cc % 10) + 10) % 10)] : null; };
    var z = [v(a0, c0), v(a0, c0 + 1), v(a0 + 1, c0), v(a0 + 1, c0 + 1)]; if (z.some(function (q) { return q == null; })) return null; var da = a - a0, dc = c - c0;
    return (z[0] * (1 - dc) + z[1] * dc) * (1 - da) + (z[2] * (1 - dc) + z[3] * dc) * da; }
  /* the field once: heights every few metres over the walk, the land lit from it, and the contour lines through it */
  function field() { if (MAP.field) return MAP.field; frame(); var b = box(), x0 = toM(0, b[1] * 0.01)[0], x1 = toM(0, b[3] * 0.01)[0], y0 = toM(b[2] * 0.01, 0)[1], y1 = toM(b[0] * 0.01, 0)[1];
    var st = Object.keys(TT).length ? 4 : 15, nx = Math.ceil((x1 - x0) / st), ny = Math.ceil((y1 - y0) / st), H = new Float32Array(nx * ny), lo = 1e9, hi = -1e9, got = 0;
    for (var j = 0; j < ny; j++) for (var i = 0; i < nx; i++) { var ll = toLL(x0 + i * st, y0 + j * st), h = hAt(ll[0], ll[1]); H[j * nx + i] = h == null ? NaN : h; if (h != null) { got++; if (h < lo) lo = h; if (h > hi) hi = h; } }
    if (got < 4) return (MAP.field = { none: 1 });
    var img = new ImageData(nx, ny), ex = 2;
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) { var o = j * nx + i, hh = H[o], q = (j * nx + i) * 4; if (hh !== hh) { img.data[q + 3] = 0; continue; }
      var hl = H[j * nx + Math.max(0, i - 1)], hr = H[j * nx + Math.min(nx - 1, i + 1)], hu = H[Math.max(0, j - 1) * nx + i], hd = H[Math.min(ny - 1, j + 1) * nx + i];
      var gx = ((hr === hr ? hr : hh) - (hl === hl ? hl : hh)) / (2 * st) * ex, gy = ((hd === hd ? hd : hh) - (hu === hu ? hu : hh)) / (2 * st) * ex;
      var sh = Math.max(0, (gx * 0.5 + gy * 0.5 + 0.707) / Math.sqrt(gx * gx + gy * gy + 1)), t = (hh - lo) / ((hi - lo) || 1);
      var base = [233 - 40 * t, 238 - 30 * t, 228 - 42 * t], k = 0.5 + 0.62 * sh; img.data[q] = Math.min(255, base[0] * k); img.data[q + 1] = Math.min(255, base[1] * k); img.data[q + 2] = Math.min(255, base[2] * k); img.data[q + 3] = 255; }
    var cvs = D.createElement('canvas'); cvs.width = nx; cvs.height = ny; cvs.getContext('2d').putImageData(img, 0, 0);
    var iv = [1, 2, 5, 10, 20, 25, 50].filter(function (s) { return (hi - lo) / s <= 30; })[0] || 50, ix = iv * 5, cs = Object.keys(TT).length ? 2 : 1, segs = [], lab = [];
    var P = function (i, j) { return [x0 + i * st, y0 + j * st]; };
    for (var lv = Math.ceil(lo / iv) * iv; lv <= hi; lv += iv) { var major = lv % ix === 0;
      for (j = 0; j < ny - cs; j += cs) for (i = 0; i < nx - cs; i += cs) { var qd = [[i, j], [i + cs, j], [i + cs, j + cs], [i, j + cs]], z = qd.map(function (p) { return H[p[1] * nx + p[0]]; }); if (z.some(function (v) { return v !== v; })) continue;
        var pts = []; for (var e = 0; e < 4; e++) { var z1 = z[e], z2 = z[(e + 1) % 4]; if ((z1 < lv) !== (z2 < lv)) { var f = (lv - z1) / (z2 - z1), p1 = P(qd[e][0], qd[e][1]), p2 = P(qd[(e + 1) % 4][0], qd[(e + 1) % 4][1]); pts.push([p1[0] + (p2[0] - p1[0]) * f, p1[1] + (p2[1] - p1[1]) * f]); } }
        if (pts.length >= 2) { segs.push({ m: major, p: pts.slice(0, 2) }); if (major && (i * 7 + j * 13) % 97 === 0) lab.push({ h: lv, p: pts[0], a: Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]) }); } if (pts.length === 4) segs.push({ m: major, p: pts.slice(2) }); } }
    MAP.iv = iv; return (MAP.field = { img: cvs, x0: x0, y0: y0, w: nx * st, h: ny * st, segs: segs, lab: lab, lo: lo, hi: hi }); }
  var cv = $('#mc'), cx = cv.getContext('2d');
  function size() { var r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); MAP.dirty = 1; }
  function paint() { requestAnimationFrame(paint); if (!MAP.dirty || $('#mp').hidden) return; MAP.dirty = 0; frame(); var d = window.devicePixelRatio || 1, W2 = cv.width / d, H2 = cv.height / d;
    if (!MAP.s) MAP.s = Math.min(W2, H2) / 900; var S = MAP.s, X = function (m) { return (m[0] - MAP.x) * S + W2 / 2; }, Y = function (m) { return (m[1] - MAP.y) * S + H2 / 2; };
    cx.setTransform(d, 0, 0, d, 0, 0); cx.fillStyle = '#E7ECE4'; cx.fillRect(0, 0, W2, H2);
    var F = MAP.view === 'land' ? field() : null; if (F && F.img) { cx.imageSmoothingEnabled = true; cx.drawImage(F.img, X([F.x0, 0]), Y([0, F.y0]), F.w * S, F.h * S); }
    var line = function (g, close) { cx.beginPath(); g.forEach(function (p, i) { var m = toM(p[0], p[1]); cx[i ? 'lineTo' : 'moveTo'](X(m), Y(m)); }); if (close) cx.closePath(); };
    (MAP.ground || []).forEach(function (e) { var t = e.t, g = e.g, closed = g.length > 2 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1];
      if (closed && (t.natural === 'wood' || t.landuse === 'forest' || t.natural === 'scrub')) { line(g, 1); cx.fillStyle = 'rgba(47,74,54,.10)'; cx.fill(); } });
    (MAP.ground || []).forEach(function (e) { var t = e.t, g = e.g; if (/pinetum/i.test(t.name || '') && g.length > 2) { line(g, 1); cx.strokeStyle = 'rgba(47,74,54,.10)'; cx.lineWidth = 400 * S; cx.lineJoin = 'round'; cx.stroke(); cx.fillStyle = 'rgba(47,74,54,.08)'; cx.fill(); cx.strokeStyle = '#2F4A36'; cx.lineWidth = 1.5; cx.setLineDash([6, 4]); cx.stroke(); cx.setLineDash([]); } });
    if (F && F.segs) { F.segs.forEach(function (q) { if (!q.m && S < 0.35) return; cx.beginPath(); cx.moveTo(X(q.p[0]), Y(q.p[0])); cx.lineTo(X(q.p[1]), Y(q.p[1])); cx.strokeStyle = q.m ? 'rgba(60,52,40,.62)' : 'rgba(60,52,40,.30)'; cx.lineWidth = q.m ? 1.3 : 0.7; cx.stroke(); });
      cx.font = '500 10px Plex, ui-monospace, monospace'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; var used = [];
      F.lab.forEach(function (l) { var x = X(l.p), y = Y(l.p); if (x < 20 || y < 70 || x > W2 - 20 || y > H2 - 70 || used.some(function (u) { return Math.abs(u[0] - x) < 110 && Math.abs(u[1] - y) < 70; })) return; used.push([x, y]);
        var a = l.a; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; cx.save(); cx.translate(x, y); cx.rotate(a); var tw = cx.measureText(l.h + '').width + 6; cx.fillStyle = 'rgba(231,236,228,.85)'; cx.fillRect(-tw / 2, -7, tw, 14); cx.fillStyle = 'rgba(60,52,40,.9)'; cx.fillText(Math.round(l.h) + '', 0, 0); cx.restore(); });
      cx.textBaseline = 'alphabetic'; }
    (MAP.ground || []).forEach(function (e) { var t = e.t, g = e.g; if (g.length === 1) { if (t.natural === 'tree') { var m = toM(g[0][0], g[0][1]); cx.beginPath(); cx.arc(X(m), Y(m), 2.5, 0, 7); cx.fillStyle = 'rgba(47,74,54,.45)'; cx.fill(); } return; }
      if (t.waterway || t.natural === 'water') { line(g, t.natural === 'water'); cx.strokeStyle = '#8FA69A'; cx.lineWidth = t.waterway === 'river' ? 4 : 2; cx.stroke(); if (t.natural === 'water') { cx.fillStyle = 'rgba(143,166,154,.35)'; cx.fill(); } }
      else if (t.highway) { line(g); var big = /^(primary|secondary|tertiary|unclassified|residential|service)$/.test(t.highway); cx.strokeStyle = '#14211A'; cx.lineWidth = big ? 2.4 : 1.3; cx.setLineDash(big ? [] : [5, 3]); cx.stroke(); cx.setLineDash([]); }
      else if (t.barrier) { line(g); cx.strokeStyle = 'rgba(20,33,26,.45)'; cx.lineWidth = 0.8; cx.setLineDash([1.5, 3]); cx.stroke(); cx.setLineDash([]); } });
    var me = G.at; if (me) { var m = toM(me.lat, me.lon); cx.beginPath(); cx.arc(X(m), Y(m), Math.max(4, me.acc * S), 0, 7); cx.fillStyle = 'rgba(20,33,26,.08)'; cx.fill(); cx.beginPath(); cx.arc(X(m), Y(m), 6, 0, 7); cx.strokeStyle = '#14211A'; cx.lineWidth = 2.5; cx.stroke(); }
    cx.font = '500 10px Plex, ui-monospace, monospace'; cx.textAlign = 'center';
    REC.forEach(function (r) { if (r.lat == null) return; var m = toM(r.lat, r.lon), x = X(m), y = Y(m); if (r.acc && r.src === 'gps' && r.acc * S > 8) { cx.beginPath(); cx.arc(x, y, r.acc * S, 0, 7); cx.fillStyle = 'rgba(47,74,54,.08)'; cx.fill(); }
      cx.beginPath(); cx.arc(x, y, r.id === CUR || r.id === MAP.place ? 8 : 5.5, 0, 7); cx.fillStyle = r.l ? '#2F4A36' : '#56655B'; cx.fill(); cx.strokeStyle = '#EEF1EC'; cx.lineWidth = 1.5; cx.stroke();
      if (S > 0.6) { cx.fillStyle = '#14211A'; cx.fillText(r.no || (r.l || '').split(' ').map(function (w, i) { return i ? w.slice(0, 4) : w[0] + '.'; }).join(' '), x, y + 17); } });
    var bar = [10, 20, 50, 100, 200, 500].filter(function (v) { return v * S > 50; })[0] || 500; cx.fillStyle = '#14211A'; cx.fillRect(12, H2 - 40, bar * S, 2); cx.textAlign = 'left'; cx.fillText(bar + ' M' + (F && F.segs ? ' · ' + MAP.iv + ' M · ' + Math.round(F.lo) + '–' + Math.round(F.hi) + ' M' : ''), 12, H2 - 46);
    cx.fillStyle = '#56655B'; cx.fillText(say(F && F.segs ? (Object.keys(TT).length ? '© OPENSTREETMAP · LINZ · MAPZEN' : '© OPENSTREETMAP · OPEN-METEO') : '© OPENSTREETMAP'), 12, H2 - 22);
    $('#mph').hidden = !MAP.place; }
  function showMap(on) { $('#mp').hidden = !on; $('#main').classList.toggle('off', on); $('#mapb').setAttribute('aria-pressed', String(on)); $('#mapb').textContent = say(on ? 'LIST' : 'MAP');
    if (on) { gps(true); MAP.gon = 1; size(); ground(); terrain(); MAP.dirty = 1; } else if (MAP.gon) { MAP.gon = 0; gps(false); } }
  $('#mapb').addEventListener('click', function () { if (MAP.place) { MAP.place = null; } showMap($('#mp').hidden); if ($('#mp').hidden && CUR) $('#sh').hidden = false; });
  /* PLAN (the ground as drawn) or TERRAIN (the land lit, with its contours) */
  var viewB = function () { $('#vw').textContent = say(MAP.view === 'land' ? 'PLAN' : 'TERRAIN'); $('#vw').setAttribute('aria-pressed', String(MAP.view === 'land')); };
  $('#vw').addEventListener('click', function () { MAP.view = MAP.view === 'land' ? 'plan' : 'land'; put('da.conifers.view.v1', MAP.view); viewB(); MAP.dirty = 1; }); viewB();
  $('#me').addEventListener('click', function () { if (!G.at) return; frame(); var m = toM(G.at.lat, G.at.lon); MAP.x = m[0]; MAP.y = m[1]; MAP.dirty = 1; });
  window.addEventListener('resize', function () { if (!$('#mp').hidden) size(); });
  (function () { var pts = {}, last = null, moved = 0, d0 = 0, s0 = 0;
    cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); pts[e.pointerId] = [e.clientX, e.clientY]; moved = 0; var k = Object.keys(pts); if (k.length === 2) { var a = pts[k[0]], b = pts[k[1]]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); s0 = MAP.s; } last = [e.clientX, e.clientY]; });
    cv.addEventListener('pointermove', function (e) { if (!pts[e.pointerId]) return; var p = pts[e.pointerId]; pts[e.pointerId] = [e.clientX, e.clientY]; var k = Object.keys(pts);
      if (k.length === 2) { var a = pts[k[0]], b = pts[k[1]]; MAP.s = Math.max(0.05, Math.min(40, s0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / (d0 || 1))); moved = 9; }
      else { MAP.x -= (e.clientX - p[0]) / MAP.s; MAP.y -= (e.clientY - p[1]) / MAP.s; moved += Math.abs(e.clientX - p[0]) + Math.abs(e.clientY - p[1]); } MAP.dirty = 1; });
    var up = function (e) { var was = !!pts[e.pointerId]; delete pts[e.pointerId]; if (!was || moved > 6 || Object.keys(pts).length) return; var r = cv.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / MAP.s + MAP.x, y = (e.clientY - r.top - r.height / 2) / MAP.s + MAP.y; frame();
      if (MAP.place) { var rr = recOf(MAP.place), ll = toLL(x, y); if (rr) { rr.lat = +ll[0].toFixed(7); rr.lon = +ll[1].toFixed(7); rr.acc = null; rr.src = 'map'; rr.gx = 0; rr.ed = Date.now(); saveRec(); } MAP.place = null; showMap(false); if (CUR) { $('#sh').hidden = false; drawSheet(); } return; }
      var best = null, bd = 22; REC.forEach(function (rc) { if (rc.lat == null) return; var m = toM(rc.lat, rc.lon), dd = Math.hypot((m[0] - x) * MAP.s, (m[1] - y) * MAP.s); if (dd < bd) { bd = dd; best = rc; } });
      if (best) { showMap(false); openSheet(best.id); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', function (e) { delete pts[e.pointerId]; });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); MAP.s = Math.max(0.05, Math.min(40, MAP.s * Math.exp(-e.deltaY / 400))); MAP.dirty = 1; }, { passive: false }); })();
  requestAnimationFrame(paint);

  /* ───────── EXPORT: one .zip of everything (a table, a map file, every photograph named by tree and what it shows), and IMPORT to bring it back ───────── */
  var since = function () { var t = get('da.conifers.out.v1', 0); return REC.filter(function (r) { return (r.ed || r.at) > t; }).length; };
  var CRC = (function () { var c, t = []; for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  var crc = function (u) { var c = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) { var parts = [], cen = [], off = 0, en = new TextEncoder();
    files.forEach(function (f) { var nm = en.encode(f.n), d = f.d, c = crc(d), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true);
      parts.push(h.buffer, nm, d); var ce = new DataView(new ArrayBuffer(46)); ce.setUint32(0, 0x02014b50, true); ce.setUint16(4, 20, true); ce.setUint16(6, 20, true); ce.setUint16(8, 0x0800, true); ce.setUint32(16, c, true); ce.setUint32(20, d.length, true); ce.setUint32(24, d.length, true); ce.setUint16(28, nm.length, true); ce.setUint32(42, off, true);
      cen.push(ce.buffer, nm); off += 30 + nm.length + d.length; });
    var cl = cen.reduce(function (a, b) { return a + b.byteLength; }, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [e.buffer]), { type: 'application/zip' }); }
  function unzip(buf) { var v = new DataView(buf), u = new Uint8Array(buf), out = [], o = buf.byteLength - 22; while (o > 0 && v.getUint32(o, true) !== 0x06054b50) o--; if (o <= 0) return Promise.resolve([]);
    var n = v.getUint16(o + 10, true), p = v.getUint32(o + 16, true), td = new TextDecoder();
    for (var i = 0; i < n; i++) { var m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true), nm = td.decode(u.subarray(p + 46, p + 46 + nl));
      var st = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true); out.push({ n: nm, m: m, d: u.subarray(st, st + cs) }); p += 46 + nl + el + cl; }
    return Promise.all(out.map(function (f) { if (f.m === 0) return f; if (f.m !== 8 || typeof DecompressionStream === 'undefined') return null;
      return new Response(new Blob([f.d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { f.d = new Uint8Array(b); return f; }, function () { return null; }); })).then(function (l) { return l.filter(Boolean); }); }
  var b64 = function (src) { var s = atob(src.split(',')[1] || ''), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  var safe = function (s) { return String(s || '').replace(/×/g, 'x').replace(/[^A-Za-z0-9.-]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); };
  var csvq = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var info = function (l) { return all().filter(function (t) { return t[0] === l; })[0] || [l, '', '', '', '']; };
  $('#out').addEventListener('click', function () { var b = this, en = new TextEncoder(), files = [], seq = {}; b.disabled = true;
    var recs = REC.map(function (r) { return JSON.parse(JSON.stringify(r)); }), jobs = [];
    recs.forEach(function (r) { (r.ph || []).forEach(function (p) { var k = (r.no || r.id) + '_' + safe(r.l || 'unknown') + '_' + p.tag; seq[k] = (seq[k] || 0) + 1; p.f = 'photos/' + k + (seq[k] > 1 ? '-' + seq[k] : '') + '.jpg';
      jobs.push(one('f', p.id).then(function (v) { if (v) files.push({ n: p.f, d: b64(v.src) }); })); }); });
    var sp = []; jobs.push(each('p', function (v) { var f = 'photos/species_' + safe(v.l) + '.jpg'; sp.push({ l: v.l, f: f }); files.push({ n: f, d: b64(v.src) }); }));
    Promise.all(jobs).then(function () { var iso = function (t) { return t ? new Date(t).toISOString() : ''; };
      var head = ['id', 'latin', 'common', 'family', 'sign_no', 'lat', 'lon', 'gps_m', 'alt_m', 'ground_m', 'where_from', 'met', 'note', 'photos'], gnd = function (r) { if (r.lat == null) return ''; var h = hAt(r.lat, r.lon); return h == null ? '' : Math.round(h * 10) / 10; };
      var rows = recs.map(function (r) { var t = info(r.l); return [r.id, r.l, t[1], t[2], r.no, r.lat, r.lon, r.acc, r.alt, gnd(r), r.src || '', iso(r.at), r.note, (r.ph || []).map(function (p) { return p.tag + ':' + p.f; }).join(' ')].map(csvq).join(','); });
      var found = Object.keys(GOT).map(function (l) { var t = info(l); return [l, t[1], t[2], iso(GOT[l]), recsFor(l).length].map(csvq).join(','); });
      var gj = { type: 'FeatureCollection', features: recs.filter(function (r) { return r.lat != null; }).map(function (r) { var t = info(r.l); return { type: 'Feature', geometry: { type: 'Point', coordinates: r.alt != null ? [r.lon, r.lat, r.alt] : [r.lon, r.lat] }, properties: { id: r.id, latin: r.l, common: t[1], family: t[2], sign_no: r.no, gps_m: r.acc, where_from: r.src, met: iso(r.at), note: r.note, photos: (r.ph || []).map(function (p) { return p.f; }) } }; }) };
      files.unshift({ n: 'trees.csv', d: en.encode('\uFEFF' + head.join(',') + '\n' + rows.join('\n') + '\n') }, { n: 'found.csv', d: en.encode('\uFEFF' + 'latin,common,family,found,trees\n' + found.join('\n') + '\n') },
        { n: 'trees.geojson', d: en.encode(JSON.stringify(gj, null, 1)) }, { n: 'conifers.json', d: en.encode(JSON.stringify({ v: 1, made: iso(Date.now()), centre: centre(), records: recs, found: GOT, mine: MINE, species: sp, ground: MAP.ground || get('da.conifers.ground.v1', {}).e || [], elev: get('da.conifers.elev.v1', {}) })) });
      var u = URL.createObjectURL(zip(files)), a = D.createElement('a'); a.href = u; a.download = 'conifers-' + new Date().toISOString().slice(0, 10) + '.zip'; a.target = '_blank'; a.rel = 'noopener'; D.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 60000); put('da.conifers.out.v1', Date.now()); b.disabled = false; draw(); }, function () { b.disabled = false; }); });
  $('#inp').addEventListener('change', function () { var f = this.files && this.files[0], me = this; if (!f) return;
    f.arrayBuffer().then(function (buf) { var u8 = new Uint8Array(buf); return u8[0] === 0x50 && u8[1] === 0x4B ? unzip(buf) : [{ n: 'conifers.json', d: u8 }]; }).then(function (fs) {
      var by = {}; fs.forEach(function (x) { by[x.n] = x.d; }); var j; try { j = JSON.parse(new TextDecoder().decode(by['conifers.json'])); } catch (e) { return; } if (!j || !Array.isArray(j.records)) return;
      var url = function (d) { var s = '', i; for (i = 0; i < d.length; i += 32768) s += String.fromCharCode.apply(null, d.subarray(i, i + 32768)); return 'data:image/jpeg;base64,' + btoa(s); };
      var thumbOf = function (src) { return new Promise(function (res) { var im = new Image(); im.onload = function () { res(shrink(im, 200, 0.72)); }; im.onerror = function () { res(''); }; im.src = src; }); };
      var jobs = []; j.records.forEach(function (r) { if (!r || !r.id) return; var mine = recOf(r.id); if (mine && (mine.ed || 0) >= (r.ed || 0)) return; (r.ph || []).forEach(function (p) { var d = p.f && by[p.f]; delete p.f; if (d) { var src = url(d); jobs.push(thumbOf(src).then(function (th) { FT[p.id] = th; return keep('f', { id: p.id, src: src, th: th, at: Date.now() }); })); } });
        r.gx = 0; if (mine) REC[REC.indexOf(mine)] = r; else REC.push(r); });
      (j.species || []).forEach(function (s) { var d = by[s.f]; if (d && !TH[s.l]) { var src = url(d); jobs.push(thumbOf(src).then(function (th) { speciesThumb(s.l, { src: src, th: th }); })); } });
      Object.keys(j.found || {}).forEach(function (l) { if (!GOT[l]) GOT[l] = j.found[l]; }); (j.mine || []).forEach(function (m) { if (m && m[0] && !MINE.some(function (x) { return x[0] === m[0]; })) MINE.push(m); });
      if (j.ground && j.ground.length && !get('da.conifers.ground.v1', null)) { MAP.ground = j.ground; } if (j.elev) { var hv = get('da.conifers.elev.v1', {}); Object.keys(j.elev).forEach(function (k) { if (!hv[k]) hv[k] = j.elev[k]; }); put('da.conifers.elev.v1', hv); MAP.elev = hv; MAP.field = null; }
      put('da.conifers.v1', GOT); put('da.conifers.mine.v1', MINE); saveRec(); return Promise.all(jobs); }).then(function () { me.value = ''; draw(); MAP.dirty = 1; }); });

  draw(); thumbs().then(draw);
  fetch('/api/settings', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { try { SAY = j.say ? JSON.parse(j.say) || {} : {}; } catch (e) { SAY = {}; }
    $('#q').placeholder = say('FIND'); $('#add').textContent = say('ADD'); $('#rec').textContent = say('RECORD'); $('#sp').placeholder = say('NAME'); $('#no').placeholder = say('NO.'); $('#nt').placeholder = say('NOTE');
    $('#gpsr').textContent = say('REDO'); $('#gpsm').textContent = say('PLACE'); $('#shx').textContent = say('DONE'); $('#me').textContent = say('ME'); viewB(); $('#mph').textContent = say('TAP THE MAP'); $('#inl').firstChild.nodeValue = say('IMPORT'); $('#mapb').textContent = say($('#mp').hidden ? 'MAP' : 'LIST'); draw(); }).catch(function () {});
})();
