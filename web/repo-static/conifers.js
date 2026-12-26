/* CONIFER LIST (/conifers): every conifer species, to walk a pinetum and tick off, each with where it comes from, one thing to know and a link.
   Each tree met is recorded where it stands (GPS, or placed on the map), with its sign's number, photographs each marked with what they show
   and a note; the map draws the ground around it from OpenStreetMap and the height of the land (contours by d3-contour); the + on the map
   draws the ground's own things as jobs (tracks, fences, drains, ponds, weeds, gates, seats, hazards) and walks through chosen trees, printed
   on 80 mm; EXPORT gives it all back (ZIP, GPX, Darwin Core CSV, GeoJSON); KEEP holds a copy off the phone under the phone's own key.
   Works with no signal: the list is here, everything met is kept on this phone (da.conifers.v1, .mine.v1, .rec.v1, .feat.v1, photographs in IndexedDB).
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
    ['Pinus aristata', 'Rocky Mountain bristlecone pine', 'Pinaceae', 'Colorado, New Mexico and Arizona', 'Its needles are flecked with white drops of resin.'],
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
  var W = 'Pinaceae|Abies alba amabilis balsamea beshanzuensis borisii-regis bracteata cephalonica chengii chensiensis cilicica colimensis concolor delavayi densa durangensis equi-trojani ernestii fabri fanjingshanensis fargesii firma flinckii forrestii fraseri georgei grandis guatemalensis hickelii hidalgensis holophylla homolepis kawakamii koreana lasiocarpa lowiana magnifica mariesii marocana nebrodensis nephrolepis nordmanniana numidica nukiangensis pindrow pinsapo procera recurvata religiosa sachalinensis semenovii sibirica spectabilis squamata veitchii vejarii yuanbaoshanensis ziyuanensis\nPinaceae|Cathaya argyrophylla\nPinaceae|Cedrus atlantica brevifolia deodara libani\nPinaceae|Keteleeria davidiana evelyniana fortunei\nPinaceae|Larix decidua gmelinii griffithii kaempferi laricina lyallii mastersiana occidentalis olgensis potaninii principis-rupprechtii sibirica speciosa ×marschlinsii\nPinaceae|Nothotsuga longibracteata\nPinaceae|Picea abies alcoquiana asperata aurantiaca brachytyla breweriana chihuahuana crassifolia engelmannii farreri glauca glehnii jezoensis koraiensis koyamae likiangensis mariana martinezii maximowiczii meyeri morrisonicola neoveitchii obovata omorika orientalis pungens purpurea retroflexa rubens schrenkiana sitchensis smithiana spinulosa torano wilsonii\nPinaceae|Pinus albicaulis amamiana aristata arizonica armandii attenuata ayacahuite balfouriana banksiana bhutanica brutia bungeana canariensis caribaea cembra cembroides chiapensis clausa contorta cooperi coulteri cubensis culminicola dabeshanensis dalatensis densata densiflora devoniana discolor douglasiana durangensis echinata edulis elliottii engelmannii estevezii fenzeliana flexilis gerardiana glabra greggii halepensis hartwegii heldreichii herrerae hwangshanensis jaliscana jeffreyi johannis kesiya koraiensis krempfii kwangtungensis lambertiana latteri lawsonii leiophylla longaeva luchuensis lumholtzii massoniana maximartinezii maximinoi merkusii monophylla montezumae monticola morrisonicola mugo muricata nelsonii nigra occidentalis oocarpa orizabensis palustris parviflora patula peuce pinaster pinceana pinea ponderosa praetermissa pringlei pseudostrobus pumila pungens quadrifolia radiata remota resinosa rigida roxburghii rzedowskii sabiniana serotina sibirica squamata strobiformis strobus sylvestris tabuliformis taeda taiwanensis tecunumanii teocote thunbergii torreyana tropicalis uncinata virginiana wallichiana wangii washoensis yecorensis yunnanensis\nPinaceae|Pseudolarix amabilis\nPinaceae|Pseudotsuga forrestii japonica macrocarpa menziesii sinensis\nPinaceae|Tsuga canadensis caroliniana chinensis diversifolia dumosa forrestii heterophylla mertensiana sieboldii ulleungensis\nCupressaceae|Actinostrobus acuminatus arenarius pyramidalis\nCupressaceae|Athrotaxis cupressoides laxifolia selaginoides\nCupressaceae|Austrocedrus chilensis\nCupressaceae|Callitris baileyi canescens columellaris drummondii endlicheri glaucophylla intratropica macleayana monticola muelleri neocaledonica oblonga preissii rhomboidea roei sulcata verrucosa\nCupressaceae|Calocedrus decurrens formosana macrolepis rupestris\nCupressaceae|Chamaecyparis formosensis lawsoniana obtusa pisifera thyoides\nCupressaceae|Cryptomeria japonica\nCupressaceae|Cunninghamia konishii lanceolata\nCupressaceae|Cupressus abramsiana arizonica atlantica austrotibetica bakeri cashmeriana chengiana duclouxiana dupreziana forbesii funebris gigantea glabra goveniana guadalupensis jiangeensis lusitanica macnabiana macrocarpa montana nevadensis nootkatensis pygmaea sargentii sempervirens stephensonii tonkinensis torulosa ×leylandii\nCupressaceae|Diselma archeri\nCupressaceae|Fitzroya cupressoides\nCupressaceae|Fokienia hodginsii\nCupressaceae|Glyptostrobus pensilis\nCupressaceae|Juniperus ashei barbadensis bermudiana blancoi brevifolia californica cedrus chinensis coahuilensis comitana communis conferta convallium deppeana drupacea durangensis excelsa flaccida foetidissima formosana gamboana gracilior grandis horizontalis indica jaliscana komarovii macrocarpa macropoda monosperma monticola occidentalis osteosperma oxycedrus phoenicea pinchotii polycarpos procera procumbens przewalskii pseudosabina recurva rigida sabina saltillensis saltuaria saxicola scopulorum semiglobosa seravschanica squamata standleyi taxifolia thurifera tibetica virginiana\nCupressaceae|Libocedrus austrocaledonica bidwillii chevalieri plumosa yateensis\nCupressaceae|Metasequoia glyptostroboides\nCupressaceae|Microbiota decussata\nCupressaceae|Neocallitropsis pancheri\nCupressaceae|Papuacedrus papuana\nCupressaceae|Pilgerodendron uviferum\nCupressaceae|Platycladus orientalis\nCupressaceae|Sequoia sempervirens\nCupressaceae|Sequoiadendron giganteum\nCupressaceae|Taiwania cryptomerioides\nCupressaceae|Taxodium distichum mucronatum\nCupressaceae|Tetraclinis articulata\nCupressaceae|Thuja koraiensis occidentalis plicata standishii sutchuenensis\nCupressaceae|Thujopsis dolabrata\nCupressaceae|Widdringtonia cedarbergensis nodiflora schwarzii whytei\nSciadopityaceae|Sciadopitys verticillata\nAraucariaceae|Agathis atropurpurea australis borneensis corbassonii dammara endertii flavescens kinabaluensis labillardieri lanceolata lenticula macrophylla microstachya montana moorei orbicula ovata robusta silbae\nAraucariaceae|Araucaria angustifolia araucana bernieri bidwillii biramulata columnaris cunninghamii goroensis heterophylla humboldtensis hunsteinii laubenfelsii luxurians montana muelleri nemorosa rulei schmidii scopulorum subulata\nAraucariaceae|Wollemia nobilis\nPodocarpaceae|Acmopyle pancheri sahniana\nPodocarpaceae|Afrocarpus falcatus gracilior mannii usambarensis\nPodocarpaceae|Dacrycarpus cinctus compactus cumingii dacrydioides expansus imbricatus kinabaluensis steupii vieillardii\nPodocarpaceae|Dacrydium araucarioides balansae beccarii cupressinum elatum guillauminii lycopodioides nausoriense nidulum novo-guineense pectinatum xanthandrum\nPodocarpaceae|Falcatifolium falciforme taxoides\nPodocarpaceae|Halocarpus bidwillii biformis kirkii\nPodocarpaceae|Lagarostrobos franklinii\nPodocarpaceae|Lepidothamnus fonkii intermedius laxifolius\nPodocarpaceae|Manoao colensoi\nPodocarpaceae|Microcachrys tetragona\nPodocarpaceae|Nageia fleuryi nagi wallichiana\nPodocarpaceae|Parasitaxus usta\nPodocarpaceae|Pherosphaera fitzgeraldii hookeriana\nPodocarpaceae|Phyllocladus alpinus aspleniifolius hypophyllus toatoa trichomanoides\nPodocarpaceae|Podocarpus acutifolius alpinus chinensis costalis cunninghamii drouynianus elatus elongatus glaucus gnidioides grayae guatemalensis henkelii lambertii laetus lawrencei latifolius macrophyllus matudae milanjianus nakaii neriifolius nivalis nubigenus oleifolius parlatorei polystachyus rumphii salignus sellowii smithii spinulosus totara\nPodocarpaceae|Prumnopitys andina ferruginea ferruginoides harmsiana ladei montana standleyi taxifolia\nPodocarpaceae|Retrophyllum comptonii minus rospigliosii vitiense\nPodocarpaceae|Saxegothaea conspicua\nPodocarpaceae|Sundacarpus amarus\nTaxaceae|Amentotaxus argotaenia formosana yunnanensis\nTaxaceae|Austrotaxus spicata\nTaxaceae|Cephalotaxus fortunei griffithii hainanensis harringtonii oliveri sinensis\nTaxaceae|Pseudotaxus chienii\nTaxaceae|Taxus baccata brevifolia canadensis chinensis contorta cuspidata floridana fuana globosa mairei sumatrana wallichiana ×media\nTaxaceae|Torreya californica fargesii grandis jackii nucifera taxifolia';
  /* older names still on signs, each to the name it is now */
  var SYN = 'Pinus picea=Pinus pinea;Chamaecyparis nootkatensis=Cupressus nootkatensis;Callitropsis nootkatensis=Cupressus nootkatensis;Xanthocyparis nootkatensis=Cupressus nootkatensis;Cupressus vietnamensis=Xanthocyparis vietnamensis;Hesperocyparis macrocarpa=Cupressus macrocarpa;Hesperocyparis arizonica=Cupressus arizonica;Hesperocyparis glabra=Cupressus glabra;Hesperocyparis lusitanica=Cupressus lusitanica;Hesperocyparis benthamii=Cupressus lusitanica;Cupressus benthamii=Cupressus lusitanica;Hesperocyparis goveniana=Cupressus goveniana;Hesperocyparis guadalupensis=Cupressus guadalupensis;Hesperocyparis forbesii=Cupressus forbesii;Hesperocyparis sargentii=Cupressus sargentii;Hesperocyparis macnabiana=Cupressus macnabiana;Hesperocyparis bakeri=Cupressus bakeri;Hesperocyparis pygmaea=Cupressus pygmaea;Hesperocyparis stephensonii=Cupressus stephensonii;Hesperocyparis montana=Cupressus montana;Hesperocyparis nevadensis=Cupressus nevadensis;Hesperocyparis abramsiana=Cupressus abramsiana;Cupressus lindleyi=Cupressus lusitanica;Cupressus himalaica=Cupressus torulosa;Cupressus corneyana=Cupressus torulosa;Cupressus whitleyana=Cupressus sempervirens;Cupressus horizontalis=Cupressus sempervirens;Cupressocyparis leylandii=Cupressus × leylandii;× Cupressocyparis leylandii=Cupressus × leylandii;Libocedrus decurrens=Calocedrus decurrens;Libocedrus chilensis=Austrocedrus chilensis;Libocedrus formosana=Calocedrus formosana;Libocedrus macrolepis=Calocedrus macrolepis;Libocedrus doniana=Libocedrus plumosa;Libocedrus uvifera=Pilgerodendron uviferum;Heyderia decurrens=Calocedrus decurrens;Thuja orientalis=Platycladus orientalis;Biota orientalis=Platycladus orientalis;Thuja lobbii=Thuja plicata;Thuja gigantea=Thuja plicata;Thuja japonica=Thuja standishii;Thuya plicata=Thuja plicata;Thuya occidentalis=Thuja occidentalis;Thujopsis dolobrata=Thujopsis dolabrata;Retinispora pisifera=Chamaecyparis pisifera;Retinospora obtusa=Chamaecyparis obtusa;Chamaecyparis taiwanensis=Chamaecyparis obtusa;Cupressus lawsoniana=Chamaecyparis lawsoniana;Cupressus obtusa=Chamaecyparis obtusa;Cupressus pisifera=Chamaecyparis pisifera;Cupressus formosensis=Chamaecyparis formosensis;Cupressus thyoides=Chamaecyparis thyoides;Sequoia gigantea=Sequoiadendron giganteum;Wellingtonia gigantea=Sequoiadendron giganteum;Sequoia wellingtonia=Sequoiadendron giganteum;Taxodium ascendens=Taxodium distichum;Taxodium mexicanum=Taxodium mucronatum;Glyptostrobus lineatus=Glyptostrobus pensilis;Cunninghamia sinensis=Cunninghamia lanceolata;Arthrotaxis selaginoides=Athrotaxis selaginoides;Arthrotaxis cupressoides=Athrotaxis cupressoides;Arthrotaxis laxifolia=Athrotaxis laxifolia;Fitzroya patagonica=Fitzroya cupressoides;Widdringtonia juniperoides=Widdringtonia cedarbergensis;Widdringtonia cupressoides=Widdringtonia nodiflora;Callitris robusta=Callitris preissii;Callitris cupressiformis=Callitris rhomboidea;Callitris calcarata=Callitris endlicheri;Callitris glauca=Callitris glaucophylla;Callitris hugelii=Callitris glaucophylla;Frenela rhomboidea=Callitris rhomboidea;Juniperus virginiana var. scopulorum=Juniperus scopulorum;Juniperus lucayana=Juniperus barbadensis;Juniperus silicicola=Juniperus virginiana;Juniperus mexicana=Juniperus ashei;Juniperus utahensis=Juniperus osteosperma;Juniperus pachyphlaea=Juniperus deppeana;Juniperus wallichiana=Juniperus indica;Juniperus coxii=Juniperus recurva;Juniperus sphaerica=Juniperus chinensis;Sabina chinensis=Juniperus chinensis;Sabina vulgaris=Juniperus sabina;Microbiota decusata=Microbiota decussata;Abies pectinata=Abies alba;Abies picea=Abies alba;Abies nobilis=Abies procera;Abies webbiana=Abies spectabilis;Abies brachyphylla=Abies homolepis;Abies insignis=Abies nordmanniana;Abies bornmuelleriana=Abies nordmanniana;Abies arizonica=Abies lasiocarpa;Abies subalpina=Abies lasiocarpa;Abies venusta=Abies bracteata;Abies baborensis=Abies numidica;Abies mexicana=Abies vejarii;Abies douglasii=Pseudotsuga menziesii;Pseudotsuga douglasii=Pseudotsuga menziesii;Pseudotsuga taxifolia=Pseudotsuga menziesii;Pseudotsuga glauca=Pseudotsuga menziesii;Pseudotsuga wilsoniana=Pseudotsuga sinensis;Pseudolarix kaempferi=Pseudolarix amabilis;Pseudolarix fortunei=Pseudolarix amabilis;Picea excelsa=Picea abies;Picea morinda=Picea smithiana;Picea alba=Picea glauca;Picea canadensis=Picea glauca;Picea nigra=Picea mariana;Picea polita=Picea torano;Picea ajanensis=Picea jezoensis;Picea bicolor=Picea alcoquiana;Picea montigena=Picea likiangensis;Picea balfouriana=Picea likiangensis;Tsuga albertiana=Tsuga heterophylla;Tsuga hookeriana=Tsuga mertensiana;Tsuga yunnanensis=Tsuga dumosa;Tsuga longibracteata=Nothotsuga longibracteata;Larix europaea=Larix decidua;Larix leptolepis=Larix kaempferi;Larix dahurica=Larix gmelinii;Larix americana=Larix laricina;Larix russica=Larix sibirica;Larix × eurolepis=Larix × marschlinsii;Larix eurolepis=Larix × marschlinsii;Larix x eurolepis=Larix × marschlinsii;Cedrus libanotica=Cedrus libani;Cedrus libanensis=Cedrus libani;Cedrus atlantica glauca=Cedrus atlantica;Keteleeria fabri=Keteleeria fortunei;Pinus insignis=Pinus radiata;Pinus laricio=Pinus nigra;Pinus austriaca=Pinus nigra;Pinus nigra var. maritima=Pinus nigra;Pinus maritima=Pinus pinaster;Pinus excelsa=Pinus wallichiana;Pinus griffithii=Pinus wallichiana;Pinus khasya=Pinus kesiya;Pinus insularis=Pinus kesiya;Pinus longifolia=Pinus roxburghii;Pinus montana=Pinus mugo;Pinus mughus=Pinus mugo;Pinus leucodermis=Pinus heldreichii;Pinus eldarica=Pinus brutia;Pinus tabulaeformis=Pinus tabuliformis;Pinus chihuahuana=Pinus leiophylla;Pinus murrayana=Pinus contorta;Pinus ayacahuite var. veitchii=Pinus ayacahuite;Pinus reflexa=Pinus strobiformis;Pinus michoacana=Pinus devoniana;Pinus rudis=Pinus hartwegii;Pinus apulcensis=Pinus pseudostrobus;Pinus oaxacana=Pinus pseudostrobus;Pinus hondurensis=Pinus caribaea;Pinus pentaphylla=Pinus parviflora;Pinus himekomatsu=Pinus parviflora;Pinus sinensis=Pinus tabuliformis;Pinus funebris=Pinus densiflora;Pinus mercusii=Pinus merkusii;Pinus cembra var. sibirica=Pinus sibirica;Pinus halepensis var. brutia=Pinus brutia;Pinus pityusa=Pinus brutia;Pinus stankewiczii=Pinus brutia;Pinus aristata var. longaeva=Pinus longaeva;Pinus cembroides var. edulis=Pinus edulis;Pinus parryana=Pinus quadrifolia;Pinus pseudostrobus var. apulcensis=Pinus pseudostrobus;Pinus oocarpa var. ochoterenae=Pinus oocarpa;Pinus patula var. longipedunculata=Pinus patula;Pinus montezumae var. lindleyi=Pinus montezumae;Pinus russelliana=Pinus montezumae;Pinus lindleyana=Pinus montezumae;Pinus tenuifolia=Pinus maximinoi;Pinus ponderosa var. jeffreyi=Pinus jeffreyi;Pinus benthamiana=Pinus ponderosa;Pinus scopulorum=Pinus ponderosa;Pinus muricata var. borealis=Pinus muricata;Pinus remorata=Pinus muricata;Pinus radiata var. binata=Pinus radiata;Araucaria imbricata=Araucaria araucana;Araucaria excelsa=Araucaria heterophylla;Araucaria brasiliana=Araucaria angustifolia;Araucaria cookii=Araucaria columnaris;Agathis alba=Agathis dammara;Agathis loranthifolia=Agathis dammara;Agathis palmerstonii=Agathis robusta;Agathis brownii=Agathis robusta;Dammara australis=Agathis australis;Podocarpus dacrydioides=Dacrycarpus dacrydioides;Podocarpus ferrugineus=Prumnopitys ferruginea;Podocarpus spicatus=Prumnopitys taxifolia;Podocarpus andinus=Prumnopitys andina;Podocarpus hallii=Podocarpus cunninghamii;Podocarpus totara var. hallii=Podocarpus cunninghamii;Podocarpus nagi=Nageia nagi;Podocarpus falcatus=Afrocarpus falcatus;Podocarpus gracilior=Afrocarpus gracilior;Podocarpus usambarensis=Afrocarpus usambarensis;Podocarpus amarus=Sundacarpus amarus;Podocarpus imbricatus=Dacrycarpus imbricatus;Podocarpus vitiensis=Retrophyllum vitiense;Podocarpus minor=Retrophyllum minus;Podocarpus rospigliosii=Retrophyllum rospigliosii;Podocarpus chilinus=Podocarpus salignus;Podocarpus montanus=Prumnopitys montana;Podocarpus utilior=Prumnopitys montana;Podocarpus ferruginoides=Prumnopitys ferruginoides;Podocarpus macrophyllus var. maki=Podocarpus macrophyllus;Podocarpus andina=Prumnopitys andina;Pectinopitys ferruginea=Prumnopitys ferruginea;Pectinopitys taxifolia=Prumnopitys taxifolia;Pectinopitys andina=Prumnopitys andina;Pectinopitys montana=Prumnopitys montana;Pectinopitys ferruginoides=Prumnopitys ferruginoides;Pectinopitys ladei=Prumnopitys ladei;Pectinopitys standleyi=Prumnopitys standleyi;Pectinopitys harmsiana=Prumnopitys harmsiana;Stachycarpus andina=Prumnopitys andina;Dacrydium franklinii=Lagarostrobos franklinii;Dacrydium bidwillii=Halocarpus bidwillii;Dacrydium biforme=Halocarpus biformis;Dacrydium kirkii=Halocarpus kirkii;Dacrydium colensoi=Manoao colensoi;Dacrydium laxifolium=Lepidothamnus laxifolius;Dacrydium intermedium=Lepidothamnus intermedius;Dacrydium fonkii=Lepidothamnus fonkii;Dacrydium taxoides=Falcatifolium taxoides;Lagarostrobos colensoi=Manoao colensoi;Microstrobos fitzgeraldii=Pherosphaera fitzgeraldii;Microstrobos niphophilus=Pherosphaera hookeriana;Phyllocladus glaucus=Phyllocladus toatoa;Phyllocladus rhomboidalis=Phyllocladus aspleniifolius;Cephalotaxus drupacea=Cephalotaxus harringtonii;Cephalotaxus pedunculata=Cephalotaxus harringtonii;Torreya myristica=Torreya californica;Tumion californicum=Torreya californica;Taxus media=Taxus × media;Taxus x media=Taxus × media;Taxus baccata fastigiata=Taxus baccata;Sciadopitys verticilata=Sciadopitys verticillata';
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
  /* a kind unticked, and when: so the untick reaches every phone on the KEY, and a later tick wins */
  var UNGOT = get('da.conifers.unfound.v1', {}); if (!UNGOT || typeof UNGOT !== 'object' || Array.isArray(UNGOT)) UNGOT = {};
  var tick = function (l, on) { var t = Date.now(); if (on) GOT[l] = Math.max(t, (UNGOT[l] || 0) + 1); else { delete GOT[l]; UNGOT[l] = t; put('da.conifers.unfound.v1', UNGOT); } put('da.conifers.v1', GOT); };
  /* each tree met: its name, the number on its sign, where it stands (GPS, or placed on the map), its photographs each with what they show, a note */
  var REC = get('da.conifers.rec.v1', []); if (!Array.isArray(REC)) REC = [];
  var TAGS = ['SIGN', 'TREE', 'CROWN', 'BARK', 'BRANCHES', 'LEAVES', 'CONES', 'MALE CONES', 'FEMALE CONES', 'SEEDS', 'BUDS', 'RESIN', 'SEASON', 'DAMAGE', 'SITE', 'OTHER'];
  /* what was seen on a tree, dated: one tap each */
  var OBS = ['NEW GROWTH', 'CANDLES', 'BUD BURST', 'NEEDLES', 'CONES', 'POLLEN', 'SEEDS', 'BARK', 'RESIN', 'WILDLIFE', 'FUNGI', 'PESTS', 'DISEASE', 'STORM', 'SEASON', 'UNUSUAL'];
  var PST = {}, PTG = null, OBO = false, HID = {};
  var LAYERS = ['lidar', 'trees', 'paths', 'areas', 'contours', 'labels'], LAYN = { lidar: 'LIDAR', trees: 'TREES', paths: 'PATHS', areas: 'AREAS', contours: 'CONTOURS', labels: 'LABELS' };
  /* one way to say what is on a tree, for a photograph's kind and for what was seen: four groups, a tap opens one, a second picks;
     first the last three used and what the season brings (southern spring candles and pollen, summer growth, autumn cones and seed, winter storms) */
  var GRP = [['WHOLE', ['TREE', 'CROWN', 'BRANCHES', 'BARK', 'SIGN', 'SITE']], ['GROWTH', ['LEAVES', 'NEEDLES', 'BUDS', 'CANDLES', 'BUD BURST', 'NEW GROWTH']], ['CONES', ['CONES', 'MALE CONES', 'POLLEN', 'FEMALE CONES', 'SEEDS']], ['CHANGE', ['SEASON', 'RESIN', 'WILDLIFE', 'FUNGI', 'PESTS', 'DISEASE', 'DAMAGE', 'STORM', 'UNUSUAL', 'OTHER']]], PKG = null;
  var NOWS = function () { var m = new Date().getMonth(); return m >= 8 && m <= 10 ? ['CANDLES', 'BUD BURST', 'POLLEN'] : m === 11 || m <= 1 ? ['NEW GROWTH', 'CONES'] : m <= 4 ? ['CONES', 'SEEDS'] : ['STORM', 'BARK']; };
  var used = function (k, x) { var a = get(k, []); if (!Array.isArray(a)) a = []; put(k, [x].concat(a.filter(function (y) { return y !== x; })).slice(0, 3)); };
  function chooser(list, attr, cur, rk) { var rc = get(rk, []); if (!Array.isArray(rc)) rc = []; var quick = rc.concat(NOWS()).filter(function (x, i, a) { return list.indexOf(x) >= 0 && a.indexOf(x) === i; }).slice(0, 3);
    var gs = GRP.map(function (g) { return [g[0], g[1].filter(function (x) { return list.indexOf(x) >= 0; })]; }).filter(function (g) { return g[1].length; }), og = gs.filter(function (g) { return g[0] === PKG; })[0];
    var b = function (x, q) { var c = [x === cur ? 'on' : '', q ? 'qk' : ''].filter(Boolean).join(' '); return '<button type="button" ' + attr + '="' + esc(x) + '"' + (c ? ' class="' + c + '"' : '') + '>' + esc(say(x)) + '</button>'; };
    return '<div class="pkr">' + gs.map(function (g) { return '<button type="button" class="grp" data-g="' + esc(g[0]) + '" aria-expanded="' + (PKG === g[0]) + '">' + esc(say(g[0])) + '</button>'; }).join('') + '</div>' +
      (og ? '<div class="pkr pkg">' + og[1].map(function (x) { return b(x); }).join('') + '</div>' : quick.length ? '<div class="pkr pkq">' + quick.map(function (x) { return b(x, 1); }).join('') + '</div>' : ''); }
  var saveRec = function () { put('da.conifers.rec.v1', REC); };
  var recOf = function (id) { return REC.filter(function (r) { return r.id === id; })[0]; };
  var recsFor = function (l) { return REC.filter(function (r) { return r.l === l; }); };
  var saveRec0 = saveRec; saveRec = function () { if (PAST) return; BYL = null; IX = null; track(); saveRec0(); keepSoon(); if (!MERGING) pinSoon(); };
  /* each tree's history: when a name, number, place, state or size changes, what it was before is kept with the date (not while it is first set) */
  var TRF = ['l', 'no', 'lat', 'lon', 'st', 'cd', 'lb', 'vf', 'gi', 'hm'], LASTR = null;
  var snapR = function (r) { var o = {}; TRF.forEach(function (f) { var v = r[f]; o[f] = v == null || v === '' ? '' : f === 'lat' || f === 'lon' ? +(+v).toFixed(6) : v; }); return o; };
  function track() { var now = Date.now(); if (!LASTR) { LASTR = {}; REC.forEach(function (r) { LASTR[r.id] = snapR(r); }); return; }
    REC.forEach(function (r) { var s = snapR(r), o = LASTR[r.id]; LASTR[r.id] = s; if (!o || MERGING || o.lat === '' || now - (r.at || 0) < 600000) return; var prev = {};
      TRF.forEach(function (f) { if (o[f] !== s[f]) prev[f] = o[f]; }); if ((prev.lat !== undefined || prev.lon !== undefined) && Math.round(metres([o.lat, o.lon], [s.lat, s.lon])) < 1 && Object.keys(prev).every(function (f) { return f === 'lat' || f === 'lon'; })) return;
      if (prev.lat !== undefined || prev.lon !== undefined) { prev.lat = o.lat; prev.lon = o.lon; } if (Object.keys(prev).length) hxAdd(r, prev); }); }
  /* which phone made a tree: four letters of its own, so five phones on one KEY can be told apart in the table */
  var ME = get('da.conifers.me.v1', ''); if (!/^[a-z0-9]{4}$/.test(ME)) { ME = Math.random().toString(36).slice(2, 6).padEnd(4, '0'); put('da.conifers.me.v1', ME); }
  /* and a word only this phone and novel.global know, never shown: it proves the four letters are this phone's when it takes one of its own trees away */
  var MW = get('da.conifers.mw.v1', ''); if (!/^[a-z0-9]{26}$/.test(MW)) { MW = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(26)), function (x) { return 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]; }).join(''); put('da.conifers.mw.v1', MW); }
  var NOTES = get('da.conifers.notes.v1', []); if (!Array.isArray(NOTES)) NOTES = [];
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* kept as the browser sees fit */ }

  /* the photographs, on this phone only: t (a tree's small one), p (its first, whole), f (every photograph of every tree met) */
  var db = null, TH = {}, FT = {};
  function store() { return new Promise(function (res) { if (db) return res(db); try { var q = indexedDB.open('novelglobal-conifers', 3); q.onupgradeneeded = function () { var d = q.result; ['t', 'p'].forEach(function (n) { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'l' }); }); if (!d.objectStoreNames.contains('f')) d.createObjectStore('f', { keyPath: 'id' }); if (!d.objectStoreNames.contains('r')) d.createObjectStore('r', { keyPath: 'l' }); };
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
  function dropPhoto(l) { var th = TH[l]; full(l).then(function (src) { snap(function () { TH[l] = th; keep('t', { l: l, th: th }); if (src) keep('p', { l: l, src: src, at: Date.now() }); }); delete TH[l]; drop('t', l); drop('p', l); draw(); }); }
  function addPhotos(r, files) { PHP[r.id] = (PHP[r.id] || 0) + 1; return [].reduce.call(files, function (p, f) { return p.then(function () { return readPhoto(f).then(function (o) { if (!o) return; r = recOf(r.id) || r; var id = uid(), n = (r.ph || []).length;
      r.ph = (r.ph || []).concat([{ id: id, tag: TAGS[Math.min(n, TAGS.length - 1)], at: Date.now() }]); FT[id] = o.th; keep('f', { id: id, src: o.src, th: o.th, at: Date.now() });
      if (o.at && (r.lat == null || (r.src !== 'map' && r.acc > 30))) { r.lat = o.at.lat; r.lon = o.at.lon; r.acc = null; r.src = 'photo'; }
      if (r.l) speciesThumb(r.l, o); r.ed = Date.now(); saveRec(); }); }); }, Promise.resolve()).then(function () { if (!--PHP[r.id]) delete PHP[r.id]; drawSheet(); draw(); }); }
  var PHP = {};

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
    if (typeof COMP !== 'undefined' && COMP) COMP.items.forEach(function (it) { if (it.l && !have[it.l] && !MINE.some(function (m) { return m[0] === it.l; })) { have[it.l] = 1; x.push([it.l, it.cn || '', '', '', '', 1]); } });
    REC.forEach(function (r) { if (r.l && !have[r.l] && !MINE.some(function (m) { return m[0] === r.l; })) { have[r.l] = 1; x.push([r.l, '', '', '', '', 1]); } }); return x; };
  /* the list's index, made once per change, not once per dot or row */
  var IX = null, BYL = null;
  var ix = function () { if (!IX) { IX = {}; all().forEach(function (t) { IX[t[0]] = t; }); } return IX; };
  var info = function (l) { return ix()[l] || [l, '', '', '', '']; };
  recsFor = function (l) { if (!BYL) { BYL = {}; REC.forEach(function (r) { (BYL[r.l] = BYL[r.l] || []).push(r); }); } return BYL[l] || []; };
  var fresh = function () { IX = null; BYL = null; };
  var MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], day = function (t) { var d = new Date(t); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
  var wiki = function (l) { return 'https://en.wikipedia.org/wiki/' + encodeURIComponent(l.replace(/ /g, '_')); };
  /* the conifers New Zealand fights as wildings (the national wilding conifer programme's ten) */
  var WILD = {}; ['Pinus contorta', 'Pseudotsuga menziesii', 'Pinus nigra', 'Pinus sylvestris', 'Pinus ponderosa', 'Pinus mugo', 'Pinus uncinata', 'Larix decidua', 'Pinus pinaster', 'Pinus radiata'].forEach(function (l) { WILD[l] = 1; });
  /* how far the nearest of a kind is from where one stands */
  var nearOf = function (rs) { if (!G.at) return ''; var d = rs.filter(function (r) { return r.lat != null; }).map(function (r) { return metres([G.at.lat, G.at.lon], [r.lat, r.lon]); }); if (!d.length) return ''; var m = Math.min.apply(0, d); return m < 3000 ? Math.round(m) + ' M' : ''; };
  /* WALK from a kind: a walk through every one of its trees, in the shortest order, ready to change or keep */
  function walkOf(l) { var rs = recsFor(l).filter(function (r) { return r.lat != null; }); if (rs.length < 2) return; snap(); var t = info(l), f = { id: uid(), k: 'walk', n: (t[1] || l).slice(0, 60), note: '', by: ME, at: Date.now(), ed: Date.now(), ph: [], g: rs.map(function (r) { return [r.lat, r.lon]; }), pi: rs.map(function (r) { return r.id; }) };
    f.ss = ssOf(f); FEAT.push(f); route(f, 1); f.ss = ssOf(f); saveFeat(); showMap(true); openFeat(f.id); }
  /* PRINT to an island's paper: only while online, and only once switched on in admin (CONIFER PRINT); SAVE always */
  var PRN = get('da.conifers.prn.v1', false), canPrint = function () { return !!PRN && navigator.onLine !== false; };
  var prnAt = 0, prnCheck = function () { if (navigator.onLine === false || Date.now() - prnAt < 20000) { if (FC) drawFeat(); return; } prnAt = Date.now(); fetch('/api/settings', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (!j) return; PRN = !!j.coniferPrint; put('da.conifers.prn.v1', PRN); if (FC) drawFeat(); if (MAP.fsel && !$('#pk').hidden) peekF(MAP.fsel); }).catch(function () {}); };
  prnCheck(); window.addEventListener('online', function () { prnAt = 0; prnCheck(); }); window.addEventListener('offline', function () { if (FC) drawFeat(); if (MAP.fsel && !$('#pk').hidden) peekF(MAP.fsel); });
  var acc = function (r) { return r.src === 'map' ? say('PLACED') : r.lat == null ? say('NO GPS') : r.acc == null ? say('GPS') : '± ' + Math.round(r.acc) + ' M'; };
  function stText(placed) { placed = placed || (typeof here === 'function' ? here() : []); var sp = {}; placed.forEach(function (r) { if (r.l) sp[r.l] = 1; }); var pk = typeof PAST !== 'undefined' && PAST ? PAST.k : '', t = pk + '|' + placed.length + '|' + Object.keys(sp).length, b = $('#st'); if (b.dataset.t === t) return; b.dataset.t = t;
    b.innerHTML = '<span>' + (pk ? '<em>' + esc(pk) + '</em> ' : '') + '<b>' + placed.length + '</b> <i>' + esc(say('TREES')) + '</i><s> · </s><b>' + Object.keys(sp).length + '</b> <i>' + esc(say('KINDS')) + '</i></span>'; }
  function draw() {
    fresh(); var L = all(), n = L.filter(function (t) { return GOT[t[0]]; }).length, q = norm(Q);
    $('#n').textContent = n + '/' + L.length; stText();
    [].forEach.call(D.querySelectorAll('.seg button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.s === SHOW)); b.textContent = say(b.dataset.w); });
    var bk = BLK && blocksOf().filter(function (b) { return b.id === BLK; })[0], rows = pick(L.filter(function (t) { var g = !!GOT[t[0]]; return (SHOW === 'all' || (SHOW === 'got') === g) && (!bk || bk.kinds[t[0]]); }), q);
    $('#list').innerHTML = rows.map(function (t) { var g = GOT[t[0]], o = OPEN === t[0], all1 = recsFor(t[0]), nt = all1.length, rs = o ? all1 : [], al = also(t, q), rf = REF[t[0]];
      return '<li class="tr' + (g ? ' got' : '') + (o ? ' open' : '') + '" data-l="' + esc(t[0]) + '"><button class="tick" aria-pressed="' + !!g + '" aria-label="' + esc(t[1] || t[0]) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg></button>' +
        '<button class="nm" aria-expanded="' + o + '"><b>' + esc(t[1] || t[0]) + (nt ? '<sup>' + nt + '</sup>' : '') + '</b><i>' + esc(al || (t[5] || !t[1] ? '' : t[0])) + '</i>' + (TH[t[0]] ? '<img class="th" src="' + TH[t[0]] + '" alt="">' : rf && rf.th ? '<img class="th rth" src="' + rf.th + '" alt="">' : '<span>' + esc(t[3]) + '</span>') + '</button>' +
        (o ? '<div class="more">' + (TH[t[0]] ? '<img class="ph" alt="" src="' + TH[t[0]] + '">' : '') + (t[4] ? '<p>' + esc(t[4]) + '</p>' : '') + '<small>' + [t[2], t[3], /New Zealand/.test(t[3] || '') ? say('NATIVE') : WILD[t[0]] ? say('WILDING') : '', g ? day(g) : ''].filter(Boolean).map(esc).join(' · ') + '</small>' + ((ALSO[t[0]] || []).length ? '<small class="was">= <i>' + ALSO[t[0]].slice(0, 3).map(esc).join(', ') + '</i></small>' : '') + (t[5] ? '' : '<a href="' + wiki(t[0]) + '" target="_blank" rel="noopener">WIKIPEDIA ↗</a>') +
          stripOf(rs) + rs.map(function (r) { var dm = G.at && r.lat != null ? Math.round(metres([G.at.lat, G.at.lon], [r.lat, r.lon])) + ' M' : '', lc = linkOf(r), np = (r.ph || []).length; return '<button class="rc" type="button" data-r="' + r.id + '">' + (r.ph || []).slice(0, 3).map(function (p) { return FT[p.id] ? '<img src="' + FT[p.id] + '" alt="">' : ''; }).join('') + '<em>' + esc([r.no ? say('NO.') + ' ' + r.no : '', hOf(r) ? Math.round(hOf(r)) + ' M' : '', PST[r.id] === 'VERIFIED' ? '✓' : PST[r.id] === 'NEEDS ID' ? say('NEEDS ID') : '', seenAt(r) ? day(seenAt(r)) : '', acc(r), dm, np > 3 ? '+' + (np - 3) : '', r.by && r.by !== ME ? r.by : ''].filter(Boolean).join(' · ')) + '</em></button>'; }).join('') +
          '<div class="acts"><label class="pk">' + esc(say('PHOTO')) + '<input type="file" accept="image/*" multiple hidden></label>' + (rs.some(function (r) { return r.lat != null; }) ? '<button class="mp" type="button">' + esc(say('MAP')) + (nearOf(rs) ? ' · ' + nearOf(rs) : '') + '</button>' : '') + (rs.filter(function (r) { return r.lat != null; }).length > 1 ? '<button class="mp wk" type="button">' + esc(say('WALK')) + '</button>' : '') + (TH[t[0]] ? '<button class="dl" type="button">' + esc(say('DELETE')) + '</button>' : '') + '</div>' +
          (rf && !rf.none && (rf.th || rf.ex) ? '<div class="rf">' + (rf.th ? '<figure class="ref"><img src="' + rf.th + '" alt=""><figcaption>' + esc(say('WIKIPEDIA')) + '</figcaption></figure>' : '') + '<p>' + esc(rf.ex) + ' <a href="' + esc(rf.u || wiki(t[0])) + '" target="_blank" rel="noopener">↗</a></p></div>' : '') + '</div>' : '') + '</li>'; }).join('');
    if (OPEN && !REF[OPEN] && all().some(function (t) { return t[0] === OPEN && !t[5]; })) refOf(OPEN).then(function (o) { if (o && OPEN) draw(); });
    if (OPEN) loadFT(recsFor(OPEN));
    var hw = $('#hero').hidden; $('#hero').hidden = !!Q; if (HL) { heroPanels(); if (hw && !Q) heroSoon(); }
    $('#out').textContent = say('EXPORT') + (since() ? ' ' + since() : ''); $('#out').classList.toggle('due', since() >= 25);
  }

  /* every photograph of a kind, from every tree and every phone, newest first; a tap opens it whole, to swipe through */
  function stripOf(rs) { var all1 = []; rs.forEach(function (r) { (r.ph || []).forEach(function (p) { all1.push({ r: r, p: p }); }); }); if (all1.length < 2) return '';
    var pt = function (q) { return q.p.at || parseInt(String(q.p.id).slice(0, -4), 36) || q.r.at || 0; }; all1.sort(function (a, b) { return pt(b) - pt(a); });
    return '<div class="strip">' + all1.map(function (q, i) { return '<button type="button" class="sp" data-i="' + i + '" data-r="' + q.r.id + '" data-p="' + esc(q.p.id) + '">' + (FT[q.p.id] ? '<img src="' + FT[q.p.id] + '" alt="">' : '<i></i>') + (q.r.no ? '<b>' + esc(q.r.no) + '</b>' : '') + '</button>'; }).join('') + '</div>'; }
  var PV = null;
  function pvShow() { var v = $('#pv'); if (!PV || !PV.l.length) { v.hidden = true; return; } var q = PV.l[PV.i], r = recOf(q.r); v.hidden = false; var im = v.querySelector('img'); im.src = FT[q.p] || ''; full2(q.p).then(function (u) { if (u && PV && PV.l[PV.i] === q) im.src = u; });
    v.querySelector('em').textContent = [PV.i + 1 + ' / ' + PV.l.length, r && r.no ? say('NO.') + ' ' + r.no : '', r && r.by ? r.by : '', r ? day(r.at) : ''].filter(Boolean).join(' · '); }
  var full2 = function (id) { return one('f', id).then(function (v) { return v ? v.src : ''; }).catch(function () { return ''; }); };
  $('#list').addEventListener('click', function (e) { var b = e.target.closest('.strip .sp'); if (!b) return; e.stopPropagation(); var st = b.parentNode; PV = { l: [].map.call(st.querySelectorAll('.sp'), function (x) { return { r: x.dataset.r, p: x.dataset.p }; }), i: +b.dataset.i }; pvShow(); }, true);
  $('#pv').addEventListener('click', function (e) { var a = e.target.closest('[data-a]'); if (a && a.dataset.a === 'x') { PV = null; pvShow(); return; } if (a && a.dataset.a === 'open') { var id = PV.l[PV.i].r; PV = null; pvShow(); openSheet(id); return; }
    if (e.target.tagName === 'IMG' && PV && Date.now() - (PV.sw || 0) > 400) { var w = this.clientWidth; PV.i = (PV.i + (e.clientX < w / 3 ? PV.l.length - 1 : 1)) % PV.l.length; pvShow(); } });
  (function () { var x0 = null; $('#pv').addEventListener('pointerdown', function (e) { x0 = e.clientX; }); $('#pv').addEventListener('pointerup', function (e) { if (x0 == null || !PV) return; var dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 50) { PV.sw = Date.now(); PV.i = (PV.i + (dx < 0 ? 1 : PV.l.length - 1)) % PV.l.length; pvShow(); } }); })();
  function loadFT(rs) { var want = []; rs.forEach(function (r) { (r.ph || []).forEach(function (p) { if (!FT[p.id]) want.push(p.id); }); }); if (!want.length) return;
    Promise.all(want.map(function (id) { return one('f', id).then(function (v) { FT[id] = v ? v.th : ''; }); })).then(function () { draw(); drawSheet();
      /* a photograph taken on another phone that had not arrived when its tree did: asked for again when the tree is opened, once a minute at most */
      var late = want.filter(function (id) { return !FT[id] && !(ASKED[id] > Date.now() - 60000); }); if (!late.length || navigator.onLine === false || PAST) return; late.forEach(function (id) { ASKED[id] = Date.now(); });
      pull(late, '@').then(function () { if (!late.some(function (id) { return FT[id]; })) return; draw(); drawSheet(); if (FC) drawFeat(); if (MAP.sel && !$('#pk').hidden && !$('#pk').classList.contains('all')) { var r = recOf(MAP.sel); if (r && (r.ph || []).some(function (p) { return late.indexOf(p.id) >= 0; })) peek(r.id); } }); }); }
  var ASKED = {};
  /* the camera can be open for a minute, and what is under it redrawn meanwhile (another phone's trees arriving): a photo button knows whose
     it is from when it was pressed, and its photo goes there though the button itself is gone */
  function cams(box, sel, whose, fn) { box = $(box); var arm = function () { box.querySelectorAll(sel).forEach(function (i) { if (i._cam) return; i._cam = 1; i._w = whose(i); i.addEventListener('click', function () { i._w = whose(i); });
      i.addEventListener('change', function () { var w = i.isConnected ? whose(i) : i._w; if (w && i.files && i.files.length) fn(w, i.files); }); }); }; new MutationObserver(arm).observe(box, { childList: true, subtree: true }); arm(); }
  cams('#list', '.pk input', function (i) { var li = i.closest('.tr'); return li && li.dataset.l; }, function (l, files) { var nr = G.at ? recsFor(l).filter(function (x) { return x.lat != null && metres([G.at.lat, G.at.lon], [x.lat, x.lon]) <= 20; }).sort(function (a, b) { return metres([G.at.lat, G.at.lon], [a.lat, a.lon]) - metres([G.at.lat, G.at.lon], [b.lat, b.lon]); })[0] : null, r = nr || newRec(l); if (nr) snap(); addPhotos(r, files); openSheet(r.id); });
  var drawn = draw; draw = function () { drawn(); var ph = OPEN && TH[OPEN] && D.querySelector('.open .ph'); if (ph) full(OPEN).then(function (u) { if (u && ph.isConnected) ph.src = u; }); };
  $('#list').addEventListener('click', function (e) { var li = e.target.closest('.tr'); if (!li) return; var l = li.dataset.l;
    var rc = e.target.closest('.rc'); if (rc) { openSheet(rc.dataset.r); return; }
    if (e.target.closest('.wk')) { walkOf(l); return; }
    if (e.target.closest('.mp')) { mapFor(l); return; }
    if (e.target.closest('.rf a')) return;
    var dl = e.target.closest('.dl'); if (dl) { if (dl.dataset.sure !== '1') { dl.dataset.sure = '1'; dl.textContent = say('DELETE') + '?'; return; } dropPhoto(l); return; }
    if (e.target.closest('.tick')) { snap(); if (GOT[l]) tick(l, false); else { tick(l, true); if (navigator.vibrate) navigator.vibrate(8); } keepSoon(); draw(); return; }
    if (e.target.closest('.nm')) { OPEN = OPEN === l ? null : l; draw(); } });
  $('.seg').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; SHOW = b.dataset.s; BLK = null; draw(); });
  (function () { var t = 0; $('#q').addEventListener('input', function () { var v = this.value.trim(); clearTimeout(t); t = setTimeout(function () { Q = v; draw(); }, 100); }); })();
  /* FIND on the map: the first kind it finds, lit and fitted, once the typing stops */
  (function () { var t = 0; $('#q').addEventListener('input', function () { if ($('#mp').hidden) return; clearTimeout(t); var q = norm(this.value); t = setTimeout(function () { if (q.length < 2) { if (MAP.focus) { MAP.focus = null; $('#fo').hidden = true; MAP.dirty = 1; } return; }
      var hit = pick(all(), q).filter(function (x) { return recsFor(x[0]).some(function (r) { return r.lat != null; }); })[0]; if (hit) mapFor(hit[0]); }, 450); }); })();
  /* a tree not on the list: its name, kept here beside the rest */
  $('#add').addEventListener('click', function () { var f = $('#addf'); f.hidden = !f.hidden; if (!f.hidden) f.querySelector('input').focus(); });
  $('#addf').addEventListener('submit', function (e) { e.preventDefault(); var v = this.querySelector('input').value.trim().slice(0, 60); if (!v) return;
    if (!all().some(function (t) { return t[0].toLowerCase() === v.toLowerCase(); })) { MINE.push([v]); put('da.conifers.mine.v1', MINE); }
    this.querySelector('input').value = ''; this.hidden = true; OPEN = v; draw(); });

  /* ───────── UNDO: every change to the trees can be taken back, one step at a time, for as long as the page is open ───────── */
  var UNDO = [], unT = 0;
  function snap(fn) { UNDO.push({ s: JSON.stringify({ r: REC, g: GOT, m: MINE, f: FEAT, w: WAYS, c: CX }), fn: fn || null }); if (UNDO.length > 60) UNDO.shift(); showUndo(); }
  function showUndo() { var b = $('#un'); b.hidden = !UNDO.length; b.textContent = say('UNDO'); clearTimeout(unT); if (UNDO.length) unT = setTimeout(function () { b.hidden = true; }, 12000); }
  /* what this phone changed goes back as a new edit, so it holds everywhere; what came from others meanwhile stays as they left it */
  var FRM = {}; function undid(cur, old, miss) { var at = {}, was = {}, bare = function (x) { return JSON.stringify(Object.assign({}, x, { ed: 0, gx: 0 })); }; cur.forEach(function (x) { at[x.id] = x; }); var out = old.map(function (o) { var c = at[o.id]; was[o.id] = 1; if (c && FRM[o.id] && FRM[o.id] === c.ed) return c; if (c && bare(c) !== bare(o)) o.ed = Date.now(); return o; });
    cur.forEach(function (c) { if (was[c.id]) return; if (FRM[c.id] === c.ed || c.by && c.by !== ME) { out.push(c); return; } var m = miss(c); if (m) out.push(m); }); return out; }
  $('#un').addEventListener('click', function () { var u = UNDO.pop(); if (!u) return; var o = JSON.parse(u.s), miss = function (x) { gone(x.id); }; REC = undid(REC, o.r, miss); Object.keys(GOT).forEach(function (l) { if (!o.g[l]) tick(l, false); }); Object.keys(o.g).forEach(function (l) { if (!GOT[l]) tick(l, true); }); GOT = Object.assign({}, GOT); MINE = o.m; if (o.f) FEAT = undid(FEAT, o.f, miss); if (o.c) { CX = undid(CX, o.c, function (x) { return { id: x.id, at: x.at, ed: Date.now(), by: x.by }; }); saveCx(); } if (o.w) { WAYS = undid(WAYS, o.w, function (x) { return Object.assign({}, x, { x: 1, ed: Date.now() }); }); saveWays(); if (MAP.wsel && !$('#pk').hidden) peekW(MAP.wsel); } var gn = goneM(), back = 0; REC.concat(FEAT).forEach(function (x) { if (gn[x.id]) { delete gn[x.id]; x.ed = Date.now(); back = 1; } (x.ph || []).forEach(function (q) { if (gn[q.id]) { delete gn[q.id]; x.ed = Date.now(); back = 1; } }); }); if (back) put('da.conifers.gone.v2', gn); if (u.fn) u.fn();
    saveRec(); put('da.conifers.v1', GOT); put('da.conifers.mine.v1', MINE); put('da.conifers.feat.v1', FEAT); if (FC) { if (!featOf(FC)) { FC = null; $('#fs').hidden = true; D.body.classList.remove('in'); } else drawFeat(); }
    if (MAP.fsel && !featOf(MAP.fsel)) peek(null);
    if (CUR) { var r = recOf(CUR); if (!r) { CUR = null; gps(false); $('#sh').hidden = true; D.body.classList.remove('in'); } else { $('#sp').value = r.l || r.no || ''; $('#no').value = r.no || ''; $('#nt').value = r.note || ''; drawSheet(); } }
    if (MAP.sel && !recOf(MAP.sel)) peek(null); else if (MAP.sel) peek(MAP.sel); draw(); MAP.dirty = 1; showUndo(); });

  /* ───────── where a tree stands: the phone's GPS watched while a tree is open or the map is up; a tree keeps its best fix of the first half
     minute; the way walked is kept as a faint line, so the parts of the pinetum not yet walked show ───────── */
  var G = { w: null, at: null, err: 0, want: 0 }, TRK = get('da.conifers.trk.v1', []), trkN = 0, OTRK = get('da.conifers.otrk.v1', {}); if (!Array.isArray(TRK)) TRK = []; if (!OTRK || typeof OTRK !== 'object') OTRK = {};
  function gps(on) { G.want = Math.max(0, G.want + (on ? 1 : -1)); if (G.want && G.w == null && navigator.geolocation) try { G.w = navigator.geolocation.watchPosition(fix, function (e) { G.err = e.code || 1; drawSheet(true); MAP.dirty = 1; }, { enableHighAccuracy: true, maximumAge: 0, timeout: 60000 }); } catch (e) { G.err = 1; }
    if (!G.want && G.w != null) { try { navigator.geolocation.clearWatch(G.w); } catch (e) { /* stopped */ } G.w = null; put('da.conifers.trk.v1', TRK); } }
  var metres = function (a, b) { var k = 111320, dx = (b[1] - a[1]) * k * Math.cos(a[0] * Math.PI / 180), dy = (b[0] - a[0]) * k; return Math.sqrt(dx * dx + dy * dy); };
  function fix(p, held) { var c = p.coords; G.err = 0; G.at = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, alt: c.altitude, aacc: c.altitudeAccuracy, t: p.timestamp || Date.now() };
    var L = TRK[TRK.length - 1]; if (c.accuracy <= 25 && (!L || metres(L, [c.latitude, c.longitude]) >= 4)) { TRK.push([+c.latitude.toFixed(6), +c.longitude.toFixed(6), Math.round(G.at.t / 1000)]); if (TRK.length > 30000) TRK.splice(0, TRK.length - 30000); if (++trkN % 10 === 0) put('da.conifers.trk.v1', TRK); }
    /* under trees one fix jumps metres: every fix of the first 45 s is kept, the poor ones (over twice the middle one) let go, the rest
       averaged by how sure each is; the radius kept is twice the phone's own (it says 68 in 100; this says 95), never under 3 m */
    var r = CUR && recOf(CUR); if (r && r.gx && Date.now() < r.gx && r.src !== 'map' && c.accuracy < 150) { var fx = G.fx && G.fx.id === r.id ? G.fx : (G.fx = { id: r.id, p: [] }); /* the place the phone already held stands only until its first fix here: the same reading twice is not twice as sure */ fx.p = fx.p.filter(function (q) { return !q[5]; }); fx.p.push([c.latitude, c.longitude, Math.max(1, c.accuracy), c.altitude, c.altitudeAccuracy, held ? 1 : 0]);
      var ac = fx.p.map(function (q) { return q[2]; }).sort(function (a, b) { return a - b; }), md = ac[ac.length >> 1], k = fx.p.filter(function (q) { return q[2] <= md * 2; }), w = 0, la = 0, lo = 0, al = 0, aw = 0;
      k.forEach(function (q) { var v = 1 / (q[2] * q[2]); w += v; la += q[0] * v; lo += q[1] * v; if (q[3] != null) { al += q[3] * v; aw += v; } });
      r.lat = +(la / w).toFixed(7); r.lon = +(lo / w).toFixed(7); r.acc = Math.max(3, Math.round(2 * md / Math.sqrt(Math.min(k.length, 4)) * 10) / 10); r.n = k.length; r.alt = aw ? Math.round(al / aw * 10) / 10 : null; r.aacc = c.altitudeAccuracy == null ? null : Math.round(c.altitudeAccuracy); r.src = 'gps'; r.gt = G.at.t; r.ed = Date.now();
      if (r.acc <= 3 && k.length >= 4) { r.gx = 0; settled(); } saveRec(); }
    walkFix(c); drawSheet(true); if (MAP.mode === 'place') placeInfo(); MAP.dirty = 1; }

  /* the fix has settled: a short buzz where the phone can, and the readout flashes where it can't */
  function settled() { try { if (navigator.vibrate) navigator.vibrate([10, 60, 10]); } catch (e) { /* none */ } var g = $('#gps'); g.classList.add('set'); setTimeout(function () { g.classList.remove('set'); }, 600); }
  /* ───────── one tree: RECORD opens it with the camera; its photographs each say what they show (tap to change); the number on its sign; a note ───────── */
  var CUR = null, RET = null, NUMD = 0;
  function newRec(l) { var r = { id: uid(), by: ME, l: l || '', no: '', at: Date.now(), ed: Date.now(), ph: [], note: '', gx: Date.now() + 45000 }; REC.push(r); saveRec(); return r; }
  function openSheet(id, from) { var r = recOf(id); if (!r) return; RET = from || null; PTG = null; OBO = false; OBP = []; if (CUR !== id) { if (CUR) closeSheet(true); CUR = id; gps(true); } peek(null); $('#sh').hidden = false; D.body.classList.add('in'); $('#rdel').dataset.sure = ''; $('#rec').textContent = say('DONE'); $('#sp').value = r.l || r.no || ''; NUMD = !r.l && r.no ? 1 : 0; $('#no').value = r.no || ''; $('#nt').value = r.note || ''; $('#sug').innerHTML = ''; loadFT([r]); var read = !!((r.l || (r.ph || []).length) && r.by && r.by !== ME); $('#sh').dataset.theirs = read ? 1 : ''; shMore(false); $('#sh .shb').scrollTop = 0; drawSheet();
    if (from === 'map' && r.lat != null && !desk()) { var tm = toM(r.lat, r.lon), H = cv.clientHeight || 640, tp = $('#sh').getBoundingClientRect().top; fly(tm[0], tm[1] + (H / 2 - Math.max(90, tp / 2 + 20)) / MAP.s, MAP.s, 300); } MAP.dirty = 1; }
  /* the rest of a tree (its number, health, girth, what was seen, its history, a note, DELETE) under MORE; someone else's opens to be read, and MORE is where it is changed */
  function shMore(on) { $('#shd').hidden = !on; var b = $('#shm'); b.setAttribute('aria-expanded', String(!!on)); b.textContent = say(on ? 'LESS' : 'MORE'); var rd = !on && $('#sh').dataset.theirs === '1'; $('#sh').dataset.read = rd ? 1 : ''; $('#sp').readOnly = rd; }
  $('#shm').addEventListener('click', function () { vib(5); shMore($('#shd').hidden); });
  (function () { var t = 0, el = $('#sh'); el.addEventListener('focusin', function (e) { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || e.target.readOnly || e.target.type === 'file') return; clearTimeout(t); el.classList.add('kb'); }); el.addEventListener('focusout', function () { clearTimeout(t); t = setTimeout(function () { el.classList.remove('kb'); }, 350); }); })();
  /* a tree begun: where this phone already knows it stands, at once */
  function seed() { if (G.at && Date.now() - G.at.t < 30000) fix({ coords: { latitude: G.at.lat, longitude: G.at.lon, accuracy: G.at.acc, altitude: G.at.alt, altitudeAccuracy: G.at.aacc }, timestamp: G.at.t }, 1); }
  function closeSheet(quiet) { var r = CUR && recOf(CUR), back = RET; gps(false); CUR = null; $('#rec').textContent = say('RECORD'); RET = null; $('#sh').hidden = true; D.body.classList.remove('in'); if (r) { r.gx = 0;
      var hit = r.l && all().filter(function (t) { return norm(t[0]) === norm(r.l); })[0]; if (hit && hit[0] !== r.l) r.l = hit[0];
      if (!r.l && !r.no && !(r.ph || []).length && !(r.ob || []).length && !r.note && !PHP[r.id]) { gone(r.id); REC = REC.filter(function (x) { return x !== r; }); } else { if (r.l) { if (!GOT[r.l]) tick(r.l, true); OPEN = r.l; var lc = linkOf(r); if (lc && back === 'map') (MAP.wipe = MAP.wipe || {})[lc.id] = Date.now() + 250; } } saveRec(); }
    if (!quiet) { draw(); MAP.dirty = 1; if (back === 'map' && r && recOf(r.id)) { if ($('#mp').hidden) showMap(true); /* no fix came: put it on the map now, or nobody else would ever see it */ if (r.lat == null) placeStart(r.id, 'map'); else peek(r.id); } } }
  var ground = function (r) { var h = r && r.lat != null ? hAt(r.lat, r.lon) : null; return h == null ? '' : Math.round(h) + ' M'; };
  function drawSheet(gpsOnly) { var r = CUR && recOf(CUR); if (!r || $('#sh').hidden) return;
    var g = $('#gps'); g.textContent = (r.src === 'map' ? say('PLACED') : r.lat == null ? (G.err ? say('NO GPS') : say('GPS') + ' …') : '± ' + Math.round(r.acc == null ? 0 : r.acc) + ' M') + (r.lat != null && ground(r) ? ' · ' + ground(r) : r.alt != null ? ' · ' + Math.round(r.alt) + ' M' : '');
    var waiting = !!(r.gx && Date.now() < r.gx && r.src !== 'map'); g.classList.toggle('wait', waiting); var due = !waiting && ((r.src === 'gps' && r.acc > 8) || r.lat == null); $('#gpsm').classList.toggle('due', due); $('#sh').dataset.due = due ? 1 : ''; $('#shw').textContent = r.by && r.by !== ME ? day(seenAt(r)) : ''; if (gpsOnly) return;
    if (!(D.activeElement && D.activeElement.id === 'gi')) $('#cnd').innerHTML = CND.map(function (c) { var v = r[c[0]]; return '<button type="button" data-c="' + c[0] + '"' + (v ? ' class="on"' : '') + '>' + esc(say(v || c[1])) + '</button>'; }).join('') + '<input id="gi" inputmode="decimal" autocomplete="off" placeholder="' + esc(say('GIRTH CM')) + '" aria-label="Girth" value="' + esc(r.gi || '') + '">' + '<input id="hi" inputmode="decimal" autocomplete="off" placeholder="' + esc(say('HEIGHT M')) + '" aria-label="Height" value="' + esc(r.hm || (r.ch ? Math.round(r.ch) : '')) + '">'; [['gi', 'CM'], ['hi', 'M']].forEach(function (q) { var i = $('#' + q[0]); if (i && i.value && D.activeElement !== i && !/[A-Z]$/.test(i.value)) i.value += ' ' + q[1]; });
    obsDraw(r);
    $('#phs').innerHTML = (r.ph || []).map(function (p, i) { return '<figure data-i="' + i + '"' + (PTG === i ? ' class="on"' : '') + '>' + (FT[p.id] ? '<img src="' + FT[p.id] + '" alt="">' : '<i></i>') + '<button class="tg" type="button">' + esc(say(p.tag)) + '</button><button class="px" type="button" aria-label="' + esc(say('DELETE')) + '">×</button></figure>'; }).join('') +
      '<label class="pa">' + esc(say('PHOTO')) + '<input type="file" accept="image/*" multiple hidden></label>' + (PTG != null && r.ph && r.ph[PTG] ? '<div class="tgp">' + chooser(TAGS, 'data-t', r.ph[PTG].tag, 'da.conifers.tgr.v1') + '</div>' : '');
    var t = r.l && info(r.l), rf = r.l && REF[r.l]; $('#shr').innerHTML = rf && rf.th ? '<figure class="ref"><img src="' + rf.th + '" alt=""><figcaption>' + esc(say('WIKIPEDIA')) + '</figcaption></figure>' + (t && t[2] ? '<small>' + esc(t[2]) + '</small>' : '') : (t && t[2] ? '<small>' + esc(t[2]) + '</small>' : '');
    if (r.l && !REF[r.l]) refOf(r.l).then(function (o) { if (o && REF[r.l] && CUR === r.id) drawSheet(); });
    $('#rdel').textContent = say('DELETE'); }
  function suggest() { var q = norm($('#sp').value); if (q.length < 2) { $('#sug').innerHTML = ''; return; }
    var m = pick(all(), q).filter(function (t) { return t[1] || norm(t[0]) !== q; }).slice(0, 5);
    $('#sug').innerHTML = m.map(function (t) { var a = also(t, q); return '<button type="button" data-l="' + esc(t[0]) + '"' + (a ? ' data-v="' + esc(a.slice(2)) + '"' : '') + '><b>' + esc(t[0]) + '</b> ' + esc(t[1] || also(t, q)) + '</button>'; }).join(''); }
  $('#sp').addEventListener('focus', function () { var r = recOf(CUR); this.dataset.was = r ? r.l || '' : ''; });
  $('#sp').addEventListener('input', function () { var r = recOf(CUR); /* a number is the number on its sign */ if (r && !this.value.trim() && NUMD) { NUMD = 0; $('#no').value = r.no = ''; } if (r && /^\d{1,5}$/.test(this.value.trim())) { NUMD = 1; $('#no').value = this.value.trim(); r.l = ''; $('#no').dispatchEvent(new Event('input')); return; } if (r) { r.l = this.value.trim().slice(0, 60); r.ed = Date.now(); saveRec(); } suggest(); });
  $('#sug').addEventListener('click', function (e) { var b = e.target.closest('button'), r = recOf(CUR); if (!b || !r) return; var was = $('#sp').dataset.was; r.l = was || ''; snap(); r.l = b.dataset.l; if (b.dataset.v) r.vt = b.dataset.v; else delete r.vt; $('#sp').value = r.l; $('#sug').innerHTML = ''; r.ed = Date.now(); saveRec(); $('#sp').dataset.was = r.l;
    if (r.ph && r.ph[0]) one('f', r.ph[0].id).then(function (v) { if (v) speciesThumb(r.l, v); }); drawSheet(); });
  $('#no').addEventListener('input', function () { var r = recOf(CUR); if (r) { r.no = this.value.trim().slice(0, 20); r.ed = Date.now(); saveRec();
      var it = COMP && r.no && COMP.items.filter(function (x) { return x.no && String(x.no) === r.no && x.l; })[0]; if (it && it.l !== r.l) { $('#sp').dataset.was = r.l || ''; $('#sug').innerHTML = '<button type="button" data-l="' + esc(it.l) + '"><b>' + esc(it.l) + '</b> ' + esc([it.cn, it.b].filter(Boolean).join(' · ')) + '</button>'; } } });
  $('#nt').addEventListener('input', function () { var r = recOf(CUR); if (r) { r.note = this.value.slice(0, 600); r.ed = Date.now(); saveRec(); } });
  cams('#phs', '.pa input', function () { return CUR; }, function (id, files) { var r = recOf(id); if (r) addPhotos(r, files); });
  $('#phs').addEventListener('click', function (e) { var gb = e.target.closest('.tgp [data-g]'), tb = e.target.closest('.tgp [data-t]'), r = recOf(CUR); if (gb) { PKG = PKG === gb.dataset.g ? null : gb.dataset.g; drawSheet(); return; } if (tb && r && r.ph && r.ph[PTG]) { r.ph[PTG].tag = tb.dataset.t; used('da.conifers.tgr.v1', tb.dataset.t); PTG = null; PKG = null; r.ed = Date.now(); saveRec(); drawSheet(); return; }
    var f = e.target.closest('figure'); if (!f || !r) return; var p = r.ph[+f.dataset.i]; if (!p) return;
    if (e.target.closest('.tg')) { PTG = PTG === +f.dataset.i ? null : +f.dataset.i; PKG = null; drawSheet(); return; }
    else if (e.target.closest('.px')) { snap(); r = recOf(CUR); var dp = r.ph.splice(+f.dataset.i, 1)[0]; if (dp) gone(dp.id); }
    else return; r.ed = Date.now(); saveRec(); drawSheet(); });
  /* what a curator asks after: is it there, how is it, can its sign be read, how sure is the name (one tap each, again to go on, back to none) */
  var CND = [['st', 'STATUS', ['ALIVE', 'DEAD', 'MISSING']], ['cd', 'HEALTH', ['GOOD', 'FAIR', 'POOR']], ['lb', 'LABEL', ['SIGN OK', 'NO SIGN', 'ILLEGIBLE', 'WRONG']], ['vf', 'ID', ['BY SIGN', 'CHECKED', 'CF.']]];
  $('#cnd').addEventListener('click', function (e) { var b = e.target.closest('button'), r = recOf(CUR); if (!b || !r) return; var c = CND.filter(function (x) { return x[0] === b.dataset.c; })[0], o = c[2], i = o.indexOf(r[c[0]]);
    r[c[0]] = i + 1 < o.length ? o[i + 1] : ''; if (!r[c[0]]) delete r[c[0]]; r.ed = Date.now(); saveRec(); drawSheet(); });
  $('#cnd').addEventListener('input', function (e) { var r = recOf(CUR); if (r && e.target.id === 'gi') { var v = e.target.value.replace(/[^0-9.]/g, '').slice(0, 6); r.gi = v; r.ed = Date.now(); saveRec(); }
    if (r && e.target.id === 'hi') { var hv = e.target.value.replace(/[^0-9.]/g, '').slice(0, 5); if (hv) r.hm = hv; else delete r.hm; r.ed = Date.now(); saveRec(); } });
  /* SEEN: what was seen on this tree today, one tap (a word with it if wanted); the tree's own history below, newest first; when it was last seen */
  var seenAt = function (r) { var t = r.at || 0; (r.ob || []).forEach(function (o) { if (+o.at > t) t = +o.at; }); (r.ph || []).forEach(function (p) { if (+p.at > t) t = +p.at; }); return t; };
  var hOf = function (r) { if (r.hm) return +r.hm; if (r.ch) return r.ch; var c = linkOf(r); return c ? c.h : null; };
  /* HISTORY: what changed on this tree and when, newest first: each change as was → now, each time it was seen, each photograph; its height over the years */
  var OBP = [], HXO = false, HXN = { l: 'NAME', no: 'NO.', st: 'STATUS', cd: 'HEALTH', lb: 'LABEL', vf: 'ID', gi: 'GIRTH CM', hm: 'HEIGHT M' };
  function hxRows(r) { var st = snapR(r), rows = [], hts = [];
    (r.hx || []).forEach(function (e) { var f = e.f || {}, bits = []; if (f.lat !== undefined && f.lat !== '' && st.lat !== '') bits.push(say('MOVED') + ' ' + Math.max(1, Math.round(metres([f.lat, f.lon], [st.lat, st.lon]))) + ' M');
      Object.keys(f).forEach(function (k) { if (!HXN[k]) return; if (k === 'hm' && st.hm !== '') hts.push([e.at, +st.hm]); bits.push(say(HXN[k]) + ' ' + (f[k] === '' ? '–' : say(String(f[k]))) + ' → ' + (st[k] === '' ? '–' : say(String(st[k])))); });
      Object.keys(f).forEach(function (k) { st[k] = f[k]; }); if (bits.length) rows.push({ at: e.at, t: bits.join(' · '), by: e.by }); });
    if (st.hm !== '') hts.push([r.at || 0, +st.hm]); (r.ob || []).forEach(function (x) { rows.push({ at: +x.at || 0, t: [say('SEEN'), say(x.c), x.t || ''].filter(Boolean).join(' · ') }); });
    (r.ph || []).forEach(function (p) { if (p.at) rows.push({ at: +p.at, ph: p.id, t: say('PHOTO') }); }); rows.push({ at: r.at || 0, t: say('RECORD') });
    return { rows: rows.sort(function (a, b) { return b.at - a.at; }), hts: hts.filter(function (h) { return h[1] > 0; }).sort(function (a, b) { return a[0] - b[0]; }) }; }
  function spark(h) { if (h.length < 2) return ''; var t0 = h[0][0], t1 = h[h.length - 1][0] || t0 + 1, lo = Math.min.apply(0, h.map(function (q) { return q[1]; })), hi = Math.max.apply(0, h.map(function (q) { return q[1]; })), X1 = function (t) { return 4 + (t - t0) / ((t1 - t0) || 1) * 132; }, Y1 = function (v) { return 24 - (v - lo) / ((hi - lo) || 1) * 20; };
    return '<svg class="hxs" viewBox="0 0 140 28" aria-hidden="true"><polyline points="' + h.map(function (q) { return X1(q[0]).toFixed(1) + ',' + Y1(q[1]).toFixed(1); }).join(' ') + '"/>' + h.map(function (q) { return '<circle cx="' + X1(q[0]).toFixed(1) + '" cy="' + Y1(q[1]).toFixed(1) + '" r="2.5"/>'; }).join('') + '</svg><em class="hxv">' + h[0][1] + ' → ' + h[h.length - 1][1] + ' M</em>'; }
  function hxDraw(r) { var o = $('#hxw'); if (!o) return; var H = hxRows(r), n = H.rows.length;
    o.innerHTML = '<div class="obh"><button type="button" class="obb" aria-expanded="' + HXO + '">' + esc(say('HISTORY')) + '</button><em>' + n + '</em></div>' + (HXO ? spark(H.hts) + '<ol class="hxl">' + H.rows.slice(0, 80).map(function (x) { return '<li><time>' + esc(day(x.at)) + '</time>' + (x.ph && FT[x.ph] ? '<img src="' + FT[x.ph] + '" alt="">' : '') + '<span>' + esc(x.t) + '</span></li>'; }).join('') + '</ol>' : ''); }
  $('#hxw').addEventListener('click', function (e) { var r = recOf(CUR); if (r && e.target.closest('.obb')) { HXO = !HXO; vib(4); hxDraw(r); } });
  function obsDraw(r) { hxDraw(r); var o = $('#obs'); if (!o) return; var ob = (r.ob || []).slice().sort(function (a, b) { return b.at - a.at; }), st = PST[r.id];
    o.innerHTML = '<div class="obh"><button type="button" class="obb" aria-expanded="' + OBO + '">' + esc(say('SEEN')) + '</button><em>' + esc([seenAt(r) ? say('LAST SEEN') + ' ' + day(seenAt(r)) : '', st ? say(st) : ''].filter(Boolean).join(' · ')) + '</em></div>' +
      (OBO ? '<div class="obn"><input id="obt" autocomplete="off" maxlength="300" placeholder="' + esc(say('NOTE')) + '" aria-label="Note"><label class="obp">' + esc(say('PHOTO')) + '<input type="file" accept="image/*" multiple hidden></label></div>' + (OBP.length ? '<div class="obq">' + OBP.map(function (id) { return FT[id] ? '<img src="' + FT[id] + '" alt="">' : ''; }).join('') + '</div>' : '') + '<div class="obc">' + chooser(OBS, 'data-o', null, 'da.conifers.obr.v1') + '</div>' : '') +
      (ob.length ? '<ol class="obl">' + ob.slice(0, 40).map(function (x) { return '<li>' + (x.p || []).map(function (id) { return FT[id] ? '<img src="' + FT[id] + '" alt="">' : ''; }).join('') + '<span>' + esc([day(x.at), say(x.c), x.t || '', x.by && x.by !== ME ? x.by : ''].filter(Boolean).join(' · ')) + '</span>' + (!x.by || x.by === ME ? '<button type="button" data-x="' + esc(x.id) + '" aria-label="' + esc(say('DELETE')) + '">×</button>' : '') + '</li>'; }).join('') + '</ol>' : ''); }
  cams('#obs', '.obp input', function () { return CUR; }, function (rid, files) { var r = recOf(rid); if (!r) return; if (rid !== CUR) { addPhotos(r, files); return; } var tv = $('#obt') ? $('#obt').value : '', got = [];
    [].reduce.call(files, function (p, fl) { return p.then(function () { return readPhoto(fl).then(function (o) { if (!o) return; var id = uid(); FT[id] = o.th; keep('f', { id: id, src: o.src, th: o.th, at: Date.now() }); got.push(id); }); }); }, Promise.resolve()).then(function () { r = recOf(rid); if (!r) return; if (rid !== CUR) { r.ph = (r.ph || []).concat(got.map(function (id) { return { id: id, tag: TAGS[1], at: Date.now() }; })); r.ed = Date.now(); saveRec(); draw(); return; } OBP = OBP.concat(got); tv = $('#obt') ? $('#obt').value : tv; obsDraw(r); if ($('#obt')) $('#obt').value = tv; vib(6); }); });
  $('#obs').addEventListener('click', function (e) { var r = recOf(CUR); if (!r) return; var b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('obb')) { OBO = !OBO; PKG = null; obsDraw(r); return; }
    if (b.dataset.g) { var tv = $('#obt') ? $('#obt').value : ''; PKG = PKG === b.dataset.g ? null : b.dataset.g; obsDraw(r); if ($('#obt')) $('#obt').value = tv; return; }
    if (b.dataset.o) { var t = $('#obt'), ob = { id: 'o' + uid(), at: Date.now(), c: b.dataset.o, t: t ? t.value.trim().slice(0, 300) : '', by: ME }; if (OBP.length) { ob.p = OBP.slice(); r.ph = (r.ph || []).concat(OBP.map(function (id) { return { id: id, tag: b.dataset.o, at: ob.at }; })); OBP = []; } r.ob = r.ob || []; r.ob.push(ob); drawSheet(); used('da.conifers.obr.v1', b.dataset.o); OBO = false; PKG = null; r.ed = Date.now(); saveRec(); obsDraw(r); try { if (navigator.vibrate) navigator.vibrate(6); } catch (x) { /* none */ } return; }
    if (b.dataset.x) { r.ob = (r.ob || []).filter(function (x) { return x.id !== b.dataset.x; }); gone(b.dataset.x); r.ed = Date.now(); saveRec(); obsDraw(r); } });

  $('#gpsr').addEventListener('click', function () { var r = recOf(CUR); if (!r) return; snap(); r = recOf(CUR); r.src = r.src === 'map' ? 'gps' : r.src; r.acc = 9999; G.fx = null; r.gx = Date.now() + 45000; if (G.at) fix({ coords: { latitude: G.at.lat, longitude: G.at.lon, accuracy: G.at.acc, altitude: G.at.alt, altitudeAccuracy: G.at.aacc }, timestamp: G.at.t }); drawSheet(); });
  $('#gpsm').addEventListener('click', function () { var r = recOf(CUR); if (!r) return; $('#sh').hidden = true; showMap(true); placeStart(r.id, 'sheet'); });
  $('#shx').addEventListener('click', function () { closeSheet(); });
  $('#shb').addEventListener('click', function () { closeSheet(); });
  /* RECORD stands aside while the list is scrolled or a name typed, and comes back when the hand stops */
  (function () { var t = 0, b = $('#rec'), away = function () { b.classList.add('away'); clearTimeout(t); t = setTimeout(function () { if (D.activeElement !== $('#q')) b.classList.remove('away'); }, 900); };
    window.addEventListener('scroll', away, { passive: true }); $('#q').addEventListener('focus', function () { b.classList.add('away'); }); $('#q').addEventListener('blur', function () { b.classList.remove('away'); }); })();
  $('#rdel').addEventListener('click', function () { var b = this, r = recOf(CUR); if (!r) return; if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = say('DELETE') + '?'; return; } b.dataset.sure = '';
    snap(); var back = RET; REC = REC.filter(function (x) { return x.id !== r.id; }); gone(r.id); saveRec(); CUR = null; $('#rec').textContent = say('RECORD'); RET = null; gps(false); $('#sh').hidden = true; D.body.classList.remove('in'); draw(); MAP.dirty = 1; if (back === 'map') showMap(true); });
  /* RECORD opens a new tree with the camera; inside a tree it reads DONE (long press: DONE and the next) */
  $('#rec').addEventListener('click', function () { if (CUR) { closeSheet(); return; } var onMap = !$('#mp').hidden, r = newRec(onMap && MAP.focus || ''); openSheet(r.id, onMap ? 'map' : null); seed(); });
  /* one camera input that no redraw can take away; the photographs go to the tree that asked */
  var CAMFOR = null; $('#cam').addEventListener('change', function () { var r = recOf(CAMFOR), fs = this.files; if (r && fs && fs.length) addPhotos(r, fs); CAMFOR = null; this.value = ''; });
  $('#rec').addEventListener('click', function () { sheet(false); }, true); $('#me').addEventListener('click', function () { sheet(false); }, true);
  (function () { var t = 0, b = $('#rec'); b.addEventListener('pointerdown', function () { if (!CUR) return; t = setTimeout(function () { t = -1; var onMap = !$('#mp').hidden, ret = RET; closeSheet(true); var r = newRec(''); openSheet(r.id, ret || (onMap ? 'map' : null)); seed(); }, 550); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (e) { b.addEventListener(e, function () { if (t > 0) clearTimeout(t); }); }); b.addEventListener('click', function (e) { if (t === -1) { t = 0; e.stopImmediatePropagation(); } }, true); })();

  /* ───────── the photograph of each kind, from Wikipedia: kept on this phone, shown smaller and marked, so one's own stay the record ───────── */
  var REF = {};
  function refStore() { return store().then(function (d) { return d && d.objectStoreNames.contains('r') ? d : null; }); }
  var PEND = {};
  function refOf(l) { if (REF[l]) return Promise.resolve(REF[l]); if (PEND[l]) return PEND[l]; return (PEND[l] = refGet(l).then(function (o) { delete PEND[l]; return o; })); }
  function refGet(l) { if (!navigator.onLine && navigator.onLine !== undefined) return Promise.resolve(null);
    return fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(l.replace(/ /g, '_')) + '?redirect=true').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || j.type === 'disambiguation') { REF[l] = { l: l, none: 1 }; return REF[l]; } var o = { l: l, ex: String(j.extract || '').slice(0, 500), u: j.content_urls && j.content_urls.mobile ? j.content_urls.mobile.page : wiki(l), at: Date.now() };
      var src = j.thumbnail && j.thumbnail.source; return (src ? fetch(src).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) { return b ? new Promise(function (res) { var u = URL.createObjectURL(b), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); res(shrink(im, 320, 0.72)); }; im.onerror = function () { URL.revokeObjectURL(u); res(''); }; im.src = u; }) : ''; }).catch(function () { return ''; }) : Promise.resolve(''))
        .then(function (th) { o.th = th; REF[l] = o; refStore().then(function (d) { if (d) try { d.transaction('r', 'readwrite').objectStore('r').put(o); } catch (e) { /* this visit */ } }); return o; }); }).catch(function () { return null; }); }
  function refsLoad() { return refStore().then(function (d) { if (d) return each('r', function (v) { REF[v.l] = v; }); }); }
  /* OFFLINE: every kind's photograph and lines fetched now, while there is signal */
  $('#off').addEventListener('click', function () { var b = this, L = all().map(function (t) { return t[0]; }).filter(function (l) { return !REF[l]; }), done = 0, fail = 0, n = L.length; if (b.disabled) return; b.disabled = true;
    var go = function () { var l = L.shift(); if (!l) return Promise.resolve(); return refOf(l).then(function (o) { done++; if (!o) fail++; b.textContent = say('OFFLINE') + ' ' + done + '/' + n; }).then(function () { return fail > 25 ? null : go(); }); };
    Promise.all([go(), go(), go(), go()]).then(function () { b.disabled = false; b.textContent = say('OFFLINE') + (fail > 25 ? '' : ' ✓'); draw(); }); });

  /* ───────── the map, three ways: PHOTO (the aerial photograph), TERRAIN (the land lit, with its contours and heights), PLAN (the ground as
     drawn). The trees met as dots in their family's colour, never on top of each other (pushed apart, a line back to where each stands);
     the way walked; the area the trees cover, with 200 m around it; a tap shows a tree, MOVE places it with the cross in the middle ───────── */
  var HOME0 = [-39.8784, 175.9652], VIEWS = ['photo', 'land', 'plan'], VN = { photo: 'PHOTO', land: 'TERRAIN', plan: 'PLAN' };
  var MAP = { s: 0, x: 0, y: 0, dirty: 1, ground: null, elev: null, view: 'land', focus: null, sel: null, mode: null, pid: null, ret: null, fam: {}, fc: [0, 0] };
  var zoomAt = function () {}, fly = function (x, y, sc, ms) { MAP.anim = { x0: MAP.x, y0: MAP.y, s0: MAP.s || sc, x1: x, y1: y, s1: sc, t0: Date.now(), ms: ms || 450 }; MAP.dirty = 1; };
  var DPR = function () { return Math.min(2, window.devicePixelRatio || 1); };
  (function () { var d = 1, raf = 0; Object.defineProperty(MAP, 'dirty', { configurable: true, get: function () { return d; }, set: function (v) { d = v; if (v && !raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(function () { raf = 0; paint(); }); } }); })();
  var FAM = { Pinaceae: '#1F3D29', Cupressaceae: '#7A8A2E', Podocarpaceae: '#8A6236', Araucariaceae: '#6A5A86', Taxaceae: '#4C807A', Sciadopityaceae: '#8C8571', '': '#56655B' };
  var famOf = function (l) { var t = info(l); return t && FAM[t[2]] ? t[2] : ''; };
  /* the pinetum is the middle, always: its own place (set from the map's middle with CENTRE), else Renfrew Road; the map opens on the named
     trees within 3 km of it, and a tree tried at home or a fix on the drive never moves it */
  var site = function () { var s = get('da.conifers.site.v1', null); return Array.isArray(s) && s.length === 2 && metres(HOME0, s) < 1000 ? s : HOME0; };
  var atSite = function (la, lo) { var s = site(); return la != null && metres(s, [la, lo]) < 3000; };
  var here = function () { return REC.filter(function (r) { return r.lat != null && atSite(r.lat, r.lon); }); };
  var centre = function () { return site(); };
  var C0 = null, KX = 0, KY = 111320;
  function frame() { C0 = C0 || centre(); KX = 111320 * Math.cos(C0[0] * Math.PI / 180); }
  var toM = function (la, lo) { return [(lo - C0[1]) * KX, (C0[0] - la) * KY]; };
  var toLL = function (x, y) { return [C0[0] - y / KY, C0[1] + x / KX]; };
  function box() { frame(); var c = toLL(MAP.fc[0], MAP.fc[1]), t = 0.01, s = Math.floor((c[0] - 0.007) / t), n = Math.ceil((c[0] + 0.007) / t), w = Math.floor((c[1] - 0.009) / t), e = Math.ceil((c[1] + 0.009) / t); return [s, w, n, e]; }
  function osm() { var b = box(), k = b.join(','), have = get('da.conifers.ground.v1', null); if (have && have.k === k) { MAP.ground = have.e; MAP.dirty = 1; }
    if (have && have.k === k && Date.now() - have.at < 7 * 864e5 && have.e.length) return;
    fetch('/api/osm?q=ground&bb=' + b.map(function (v) { return (v * 0.01).toFixed(2); }).join(',')).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (!j || !Array.isArray(j.elements)) return;
      var e = j.elements.map(function (el) { var tg = el.tags || {}; return { t: tg, g: el.geometry ? el.geometry.map(function (p) { return [+p.lat.toFixed(6), +p.lon.toFixed(6)]; }) : el.lat != null ? [[el.lat, el.lon]] : [] }; }).filter(function (x) { return x.g.length; });
      MAP.ground = e; put('da.conifers.ground.v1', { k: k, at: Date.now(), e: e }); MAP.dirty = 1; heroSoon(); }).catch(function () {});
    var hv = get('da.conifers.elev.v1', {}), need = []; for (var i = b[0]; i < b[2]; i++) for (var j = b[1]; j < b[3]; j++) if (!hv[i + ',' + j]) need.push(i + ',' + j);
    MAP.elev = hv; need.forEach(function (ij) { fetch('/api/elev?t=' + ij).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (!j || !j.elements || !j.elements[0]) return; hv[ij] = j.elements[0].h; put('da.conifers.elev.v1', hv); MAP.elev = hv; MAP.field = null; MAP.dirty = 1; }).catch(function () {}); }); }
  /* ───────── the lie of the land: heights from the open terrain tiles (in New Zealand, LINZ's 8 m model; through novel.global, kept on this
     phone for the walk), else Open-Meteo's 90 m grid; shown as the land lit from the north-west, with contour lines and their heights ───────── */
  var TT = {}, TZ = 15, TC = 'conifers-terrain-v1';
  function tileXY(la, lo) { var n = 1 << TZ, r = la * Math.PI / 180; return [(lo + 180) / 360 * n, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n]; }
  function terrain() { if (!LID || (LID.ok ? !LID.ai && !LID.aiF : LID !== null)) { if (!MAP.tq) MAP.tq = setTimeout(function () { MAP.tq = 0; terrain(); }, 1500); return; } var b = box().map(function (v) { return v * 0.01; }), a = tileXY(b[2], b[1]), c = tileXY(b[0], b[3]), jobs = [];
    for (var x = Math.floor(a[0]); x <= Math.floor(c[0]); x++) for (var y = Math.floor(a[1]); y <= Math.floor(c[1]); y++) (function (x, y) { var k = x + ',' + y, u = '/api/terrain?z=' + TZ + '&x=' + x + '&y=' + y; if (TT[k] || TT['p' + k]) return; TT['p' + k] = 1;
      jobs.push((typeof caches !== 'undefined' ? caches.open(TC).then(function (cc) { return cc.match(u).then(function (hit) { return hit || fetch(u).then(function (r) { if (r.ok) cc.put(u, r.clone()); return r; }); }); }) : fetch(u)).then(function (r) { return r && r.ok ? r.blob() : null; })
        .then(function (bl) { return bl && createImageBitmap(bl); }).then(function (im) { if (!im) return; var q = D.createElement('canvas'); q.width = 256; q.height = 256; var g = q.getContext('2d'); g.drawImage(im, 0, 0); var px = g.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
          for (var i = 0; i < 65536; i++) h[i] = px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768; TT[k] = h; }).catch(function () {})); })(x, y);
    if (jobs.length) Promise.all(jobs).then(function () { if (MAP.field && !MAP.field.none) MAP.old = MAP.field; MAP.field = null; MAP.dirty = 1; }); }
  /* the height at a point: the terrain tiles when there, else the 90 m grid */
  function hAt(la, lo) { var p = tileXY(la, lo), tx = Math.floor(p[0]), ty = Math.floor(p[1]), t = TT[tx + ',' + ty];
    if (t) { var fx = Math.min(254.999, Math.max(0, (p[0] - tx) * 256 - 0.5)), fy = Math.min(254.999, Math.max(0, (p[1] - ty) * 256 - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), dx = fx - x0, dy = fy - y0, i = y0 * 256 + x0;
      return (t[i] * (1 - dx) + t[i + 1] * dx) * (1 - dy) + (t[i + 256] * (1 - dx) + t[i + 257] * dx) * dy; }
    var hv = MAP.elev || {}, a = la / 0.01 * 10 - 0.5, c = lo / 0.01 * 10 - 0.5, a0 = Math.floor(a), c0 = Math.floor(c), v = function (aa, cc) { var g = hv[Math.floor(aa / 10) + ',' + Math.floor(cc / 10)]; return g ? g[(((aa % 10) + 10) % 10) * 10 + (((cc % 10) + 10) % 10)] : null; };
    var z = [v(a0, c0), v(a0, c0 + 1), v(a0 + 1, c0), v(a0 + 1, c0 + 1)]; if (z.some(function (q) { return q == null; })) return null; var da = a - a0, dc = c - c0;
    return (z[0] * (1 - dc) + z[1] * dc) * (1 - da) + (z[2] * (1 - dc) + z[3] * dc) * da; }
  /* the field: heights every few metres over the pinetum and 700 m about it, the land lit from the north-west, and its contour lines
     (d3-contour, loaded only when wanted); made after the map is first drawn, never in the way of it */
  var D3P = null;
  function d3c() { if (window.d3 && window.d3.contours) return Promise.resolve(window.d3); if (!D3P) D3P = new Promise(function (res) { var sc = D.createElement('script'); sc.src = '/vendor/d3-contour.js'; sc.onload = function () { res(window.d3 && window.d3.contours ? window.d3 : null); }; sc.onerror = function () { D3P = null; res(null); }; D.head.appendChild(sc); }); return D3P; }
  function fieldSoon() { if (MAP.field || MAP.fq) return; MAP.fq = setTimeout(function () { MAP.fq = 0; if (MAP.field) return; field(); MAP.dirty = 1; }, 60); }
  function field() { if (MAP.field) return MAP.field; frame(); var R0 = 700, fine = Object.keys(TT).some(function (k) { return k[0] !== 'p'; }), st = fine ? 4 : 15, nx = Math.ceil(2 * R0 / st) + 1, ny = nx, x0 = MAP.fc[0] - R0, y0 = MAP.fc[1] - R0;
    var H = new Float32Array(nx * ny), lo = 1e9, hi = -1e9, got = 0, i, j;
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) { var ll = toLL(x0 + i * st, y0 + j * st), h = hAt(ll[0], ll[1]); H[j * nx + i] = h == null ? NaN : h; if (h != null) { got++; if (h < lo) lo = h; if (h > hi) hi = h; } }
    if (got < 4) return (MAP.field = { none: 1 });
    var img = new ImageData(nx, ny), ex = 2, dd = img.data, shd = new ImageData(nx, ny), sd = shd.data;
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) { var o = j * nx + i, hh = H[o], q = o * 4; if (hh !== hh) continue;
      var hl = H[o - (i > 0 ? 1 : 0)], hr = H[o + (i < nx - 1 ? 1 : 0)], hu = H[o - (j > 0 ? nx : 0)], hd = H[o + (j < ny - 1 ? nx : 0)];
      var gx = ((hr === hr ? hr : hh) - (hl === hl ? hl : hh)) / (2 * st) * ex, gy = ((hd === hd ? hd : hh) - (hu === hu ? hu : hh)) / (2 * st) * ex;
      var sh = Math.max(0, (gx * 0.5 + gy * 0.5 + 0.707) / Math.sqrt(gx * gx + gy * gy + 1)), t = (hh - lo) / ((hi - lo) || 1), k = 0.5 + 0.62 * sh;
      dd[q] = Math.min(255, (233 - 40 * t) * k); dd[q + 1] = Math.min(255, (238 - 30 * t) * k); dd[q + 2] = Math.min(255, (228 - 42 * t) * k); dd[q + 3] = 255;
      var gy0 = Math.min(255, 255 * (0.62 + 0.42 * sh) - 14 * t); sd[q] = gy0; sd[q + 1] = gy0 + 2; sd[q + 2] = gy0 - 2; sd[q + 3] = 255; }
    var cvs = D.createElement('canvas'); cvs.width = nx; cvs.height = ny; cvs.getContext('2d').putImageData(img, 0, 0); var scv = D.createElement('canvas'); scv.width = nx; scv.height = ny; scv.getContext('2d').putImageData(shd, 0, 0);
    var iv = [1, 2, 5, 10, 20, 25, 50].filter(function (v) { return (hi - lo) / v <= 30; })[0] || 50, F = { img: cvs, sh: scv, cover: null, x0: x0 - st / 2, y0: y0 - st / 2, w: nx * st, h: ny * st, nx: nx, ny: ny, st: st, lines: null, lo: lo, hi: hi }; MAP.iv = iv; MAP.field = F; coverOf(F); heroSoon();
    /* the contour lines: each ring of d3's contours as metres, broken where it only runs along the edge of the field */
    d3c().then(function (d3) { if (!d3 || MAP.field !== F) return; var v = new Float64Array(nx * ny), lv = [], L = [], lab = [];
      for (var n = 0; n < v.length; n++) v[n] = H[n] === H[n] ? H[n] : lo - 1; for (var z = Math.ceil(lo / iv) * iv; z <= hi; z += iv) lv.push(z);
      var edge = function (p) { return p[0] <= 0.01 || p[1] <= 0.01 || p[0] >= nx - 0.01 || p[1] >= ny - 0.01; }, M = function (p) { return [x0 + (p[0] - 0.5) * st, y0 + (p[1] - 0.5) * st]; };
      d3.contours().size([nx, ny]).thresholds(lv)(v).forEach(function (c) { var major = c.value % (iv * 5) === 0;
        c.coordinates.forEach(function (poly) { poly.forEach(function (ring) { var cur = [], run = 0, put0 = function () { if (cur.length > 1) { L.push({ m: major, p: cur }); } cur = []; };
          for (var r = 0; r < ring.length; r++) { var p = ring[r]; if (edge(p) && r && edge(ring[r - 1])) { put0(); continue; } var m = M(p); if (cur.length) { var a = cur[cur.length - 1]; run += Math.hypot(m[0] - a[0], m[1] - a[1]); if (major && run > 260) { run = 0; lab.push({ h: c.value, p: m, a: Math.atan2(m[1] - a[1], m[0] - a[0]) }); } } cur.push(m); }
          put0(); }); }); });
      F.lines = L; F.lab = lab; MAP.dirty = 1; heroSoon(); }); return F; }
  /* the canopy: read from the aerial photograph (dark and green is tree), laid on the field's own grid, softened at its edges */
  var COV = {};
  function coverOf(F) { var z = 16, c0 = toLL(F.x0, F.y0), c1 = toLL(F.x0 + F.w, F.y0 + F.h), a = tXY(c0[0], c0[1], z), b = tXY(c1[0], c1[1], z), q = D.createElement('canvas'), g = q.getContext('2d'), jobs = [];
    q.width = F.nx; q.height = F.ny; var k = F.nx / F.w;
    for (var x = Math.floor(a[0]); x <= Math.floor(b[0]); x++) for (var y = Math.floor(a[1]); y <= Math.floor(b[1]); y++) (function (x, y) { var key = z + '/' + y + '/' + x;
      jobs.push((COV[key] || (COV[key] = new Promise(function (res) { var im = new Image(); im.crossOrigin = 'anonymous'; im.onload = function () { res(im); }; im.onerror = function () { delete COV[key]; res(null); }; im.src = ESRI + key; })))
        .then(function (im) { if (!im) return; var p0 = toM(t2la(y, z), t2lo(x, z)), p1 = toM(t2la(y + 1, z), t2lo(x + 1, z)); g.drawImage(im, (p0[0] - F.x0) * k, (p0[1] - F.y0) * k, (p1[0] - p0[0]) * k + 0.5, (p1[1] - p0[1]) * k + 0.5); })); })(x, y);
    Promise.all(jobs).then(function () { if (MAP.field !== F) return; var d; try { d = g.getImageData(0, 0, F.nx, F.ny); } catch (e) { return; } var px = d.data, n = F.nx * F.ny, v = new Float32Array(n), i;
      for (i = 0; i < n; i++) { var r = px[i * 4], gg = px[i * 4 + 1], bb = px[i * 4 + 2], al = px[i * 4 + 3], lum = 0.3 * r + 0.59 * gg + 0.11 * bb; v[i] = al && gg + 4 >= bb && lum < 92 ? Math.min(1, (92 - lum) / 34) : 0; }
      var w = F.nx, out = g.createImageData(w, F.ny), o = out.data; for (i = 0; i < n; i++) { var x0 = i % w, y0 = (i / w) | 0, s = 0, m = 0; for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) { var xx = x0 + dx, yy = y0 + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= F.ny) continue; s += v[yy * w + xx]; m++; }
        var c = s / m, aa = Math.max(0, Math.min(1, (c - 0.28) / 0.3)); o[i * 4] = 150; o[i * 4 + 1] = 176; o[i * 4 + 2] = 140; o[i * 4 + 3] = Math.round(aa * 235); }
      g.clearRect(0, 0, w, F.ny); g.putImageData(out, 0, 0); F.cover = q; MAP.dirty = 1; heroSoon(); }); }
  /* the land, drawn: pale open ground, the canopy in sage, the hills lit from the north-west laid over both */
  function landBase(g, X, Y, S, W2, H2, F) { g.fillStyle = '#E6EBDD'; g.fillRect(0, 0, W2, H2); if (!F) return; var x = X([F.x0, 0]), y = Y([0, F.y0]), w = F.w * S, h = F.h * S; g.imageSmoothingEnabled = true;
    var ca = S < 1.2 ? 1 : Math.max(0, 1 - (S - 1.2) / 2.4); if (F.cover && ca > 0) { g.globalAlpha = ca; g.drawImage(F.cover, x, y, w, h); g.globalAlpha = 1; } if (F.sh) { g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(F.sh, x, y, w, h); g.restore(); } }
  /* the aerial photograph, a tile at a time (held while the page is open); a missing tile drawn from the one above it */
  var IMG = {}, IMGN = [], ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/';
  var t2lo = function (x, z) { return x / (1 << z) * 360 - 180; }, t2la = function (y, z) { var n = Math.PI - 2 * Math.PI * y / (1 << z); return 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };
  var tXY = function (la, lo, z) { var n = 1 << z, r = la * Math.PI / 180; return [(lo + 180) / 360 * n, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n]; };
  function img(z, x, y) { var k = z + '/' + y + '/' + x, im = IMG[k]; if (im) return im.ok ? im : null; im = IMG[k] = new Image(); im.onload = function () { im.ok = 1; MAP.dirty = 1; }; im.src = ESRI + k; IMGN.push(k); if (IMGN.length > 500) delete IMG[IMGN.shift()]; return null; }
  /* LINZ's surveys over it (farm-air.js): sharper, newer, set down on the same ground as the laser, and back to 1984 */
  var YV = 0, YL = null, YLO = null;
  /* on PHOTO, with nothing else open: the years on one line above the dock */
  function yline() { var on = !!(window.AIR && MAP.view === 'photo' && !$('#mp').hidden && ($('#lg').hidden || $('#lg').classList.contains('go') || desk()) && $('#pk').hidden && $('#tpl').hidden && $('#sh').hidden && !MAP.mode); if (on === YLO) return; YLO = on; if (on && !YL) YL = window.AIR.line($('#yl'), { year: YR, name: say('YEAR'), move: function (v) { YV = v; MAP.dirty = 1; }, rest: function (y) { YV = 0; YR = y; put('da.conifers.yr.v1', YR); MAP.dirty = 1; } }); if (!on && YL) { YL.stop(); YV = 0; } $('#yl').hidden = !on; }
  var YR = get('da.conifers.yr.v1', 2026); function air(W2, H2, S, d) { if (!window.AIR) return 0; if (!MAP.airQ) { MAP.airQ = 1; window.AIR.on(function () { MAP.dirty = 1; }); } var q = window.AIR.mix(cx, W2, H2, d, YV || YR, function (x, y) { return toLL(MAP.x + (x - W2 / 2) / S, MAP.y + (y - H2 / 2) / S); }); cx.setTransform(d, 0, 0, d, 0, 0); cv.dataset.air = q.got; return q.got; }
  function photo(W2, H2, S, X, Y) { var d = window.devicePixelRatio || 1, n = 0,
      z = Math.max(12, Math.min(19, Math.ceil(Math.log2(40075016 * Math.cos(C0[0] * Math.PI / 180) * S * Math.min(d, 2) / 256)))); var tl = toLL(MAP.x - W2 / 2 / S, MAP.y - H2 / 2 / S), br = toLL(MAP.x + W2 / 2 / S, MAP.y + H2 / 2 / S), a = tXY(tl[0], tl[1], z), b = tXY(br[0], br[1], z);
    for (var x = Math.floor(a[0]); x <= Math.floor(b[0]); x++) for (var y = Math.floor(a[1]); y <= Math.floor(b[1]); y++) { var p0 = toM(t2la(y, z), t2lo(x, z)), p1 = toM(t2la(y + 1, z), t2lo(x + 1, z)), dx = X(p0), dy = Y(p0), dw = X(p1) - dx, dh = Y(p1) - dy, im = img(z, x, y);
      if (im) { cx.drawImage(im, dx, dy, dw + 0.5, dh + 0.5); n++; continue; }
      for (var up = 1; up <= 4; up++) { var pz = z - up, px = x >> up, py = y >> up, pi = IMG[pz + '/' + py + '/' + px]; if (pi && pi.ok) { var f = 256 / (1 << up); cx.drawImage(pi, (x - (px << up)) * f, (y - (py << up)) * f, f, f, dx, dy, dw + 0.5, dh + 0.5); break; } } }
    return n; }
  var cv = $('#mc'), cx = cv.getContext('2d');
  function size() { var r = cv.getBoundingClientRect(), d = DPR(); cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); MAP.dirty = 1; }
  /* the area the trees cover: their outline (convex hull), in hectares */
  function hull(P) { if (P.length < 3) return null; P = P.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); var cr = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }, lo = [], up = [], i;
    for (i = 0; i < P.length; i++) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], P[i]) <= 0) lo.pop(); lo.push(P[i]); }
    for (i = P.length - 1; i >= 0; i--) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], P[i]) <= 0) up.pop(); up.push(P[i]); } up.pop(); lo.pop(); return lo.concat(up); }
  var haOf = function (h) { var a = 0; for (var i = 0; i < h.length; i++) { var p = h[i], q = h[(i + 1) % h.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2 / 1e4; };
  /* the dots laid out: each pushed off the others until none touch, a fine line back to where its tree stands */
  function layout(P, R) { for (var it = 0; it < 12; it++) { var moved = 0, cell = {}, k = R * 2 + 3; P.forEach(function (p, i) { var key = Math.floor(p.x / k) + ',' + Math.floor(p.y / k); (cell[key] = cell[key] || []).push(i); });
      P.forEach(function (p, i) { var cx0 = Math.floor(p.x / k), cy0 = Math.floor(p.y / k); for (var gx = -1; gx <= 1; gx++) for (var gy = -1; gy <= 1; gy++) (cell[(cx0 + gx) + ',' + (cy0 + gy)] || []).forEach(function (j) { if (j <= i) return; var q = P[j], dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
          if (d2 < k * k) { var d = Math.sqrt(d2) || 0.01, a = d2 ? 0 : (i * 2.399), ux = d2 ? dx / d : Math.cos(a), uy = d2 ? dy / d : Math.sin(a), push = (k - d) / 2; p.x -= ux * push; p.y -= uy * push; q.x += ux * push; q.y += uy * push; moved++; } }); });
      if (!moved) break; } return P; }
  /* while the map moves: the last sharp picture moved, the coarse land only where it does not reach; drawn sharp again once still */
  var SN = null, SHN = null;
  function glide(d, W, H, S, X, Y, V, NOW) { var fresh = SHN && SHN.v === V && SHN.w === cv.width && SHN.h === cv.height; if (!fresh || MAP.mode || MAP.intro || !(MAP.gest && MAP.gestT && NOW - MAP.gestT < 110 || MAP.anim || MAP.fling)) { if (SN) SN.on = 0; return false; }
    if (!SN) { SN = { c: D.createElement('canvas') }; } if (!SN.on) { if (SN.c.width !== cv.width || SN.c.height !== cv.height) { SN.c.width = cv.width; SN.c.height = cv.height; SN.g = SN.c.getContext('2d', { alpha: false }); } SN.g.drawImage(cv, 0, 0); SN.v = SHN; SN.on = 1; }
    var k = S / SN.v.s, x = (SN.v.x - MAP.x) * S + W / 2 * (1 - k), y = (SN.v.y - MAP.y) * S + H / 2 * (1 - k), cov = Math.max(0, Math.min(W, x + W * k) - Math.max(0, x)) * Math.max(0, Math.min(H, y + H * k) - Math.max(0, y)) / (W * H); if (cov < 0.45 || k > 3) { SN.on = 0; return false; }
    cx.setTransform(d, 0, 0, d, 0, 0); if (x > 0 || y > 0 || x + W * k < W || y + H * k < H) { cx.save(); cx.beginPath(); cx.rect(0, 0, W, H); cx.rect(x, y, W * k, H * k); cx.clip('evenodd'); cx.fillStyle = V === 'photo' ? '#3A4239' : V === 'plan' ? '#F3F4EE' : '#E8ECE2'; cx.fillRect(0, 0, W, H); if (V === 'photo') photo(W, H, S, X, Y); else if (V === 'land') { farmLand(cx, X, Y, S, W, H, 1, NOW); if (FM.a >= 1) farmClip(cx, X, Y); if (LID && LID.ai && LID.gr) cx.drawImage(LID.ai, X([LID.gr[0], 0]), Y([0, LID.gr[1]]), LID.gr[2] * S, LID.gr[3] * S); } cx.restore(); }
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'low'; cx.drawImage(SN.c, x, y, W * k, H * k); scaleBar(S, V === 'photo'); return true; }
  /* the scale stands still while the map moves under it */
  var FOOT = 0; function scaleBar(S, light, foot) { var bar = [10, 20, 50, 100, 200, 500].filter(function (v) { return v * S > 44; })[0] || 500, e = $('#sb'); if (foot != null) FOOT = foot; e.hidden = FOOT < 40; e.style.top = (FOOT - 30) + 'px'; e.style.color = light ? '#EEF1EC' : '#14211A'; e.lastChild.style.width = (bar * S).toFixed(1) + 'px'; if (e.dataset.m !== String(bar)) { e.dataset.m = bar; e.firstChild.textContent = bar + ' M'; } }
  function paint() { if (!MAP.dirty || $('#mp').hidden) return; MAP.dirty = 0; yline(); frame(); lidM(); var d = DPR(), W2 = cv.width / d, H2 = cv.height / d, NOW = Date.now(), MORE = 0;
    if (MAP.anim) { var an = MAP.anim, tt = Math.min(1, (NOW - an.t0) / an.ms), ee = 1 - Math.pow(1 - tt, 3); MAP.x = an.x0 + (an.x1 - an.x0) * ee; MAP.y = an.y0 + (an.y1 - an.y0) * ee; MAP.s = Math.exp(Math.log(an.s0) + (Math.log(an.s1) - Math.log(an.s0)) * ee); if (tt < 1) MORE = 1; else MAP.anim = null; }
    if (MAP.fling) { var fl = MAP.fling, fdt = Math.min(64, NOW - fl.t); fl.t = NOW; MAP.x -= fl.vx * fdt / (MAP.s || 1); MAP.y -= fl.vy * fdt / (MAP.s || 1); var fk = Math.pow(0.92, fdt / 16); fl.vx *= fk; fl.vy *= fk; if (Math.hypot(fl.vx, fl.vy) < 0.02) MAP.fling = null; else MORE = 1; }
    if (!MAP.s) MAP.s = Math.min(W2, H2) / 700; var FB = FM.ok ? farmBox() : null; /* out to the foot of the ranges, and never past what is drawn */ var FW = FB && FM.j.wide ? [FB[0] + FM.j.wide[0] * FB[4], FB[1] + FM.j.wide[1] * FB[5], FB[0] + FM.j.wide[2] * FB[4], FB[1] + FM.j.wide[3] * FB[5]] : [-1500, -1500, 1500, 1500]; MAP.s = Math.max(FB ? Math.max(W2 / (FW[2] - FW[0]), H2 / (FW[3] - FW[1])) : 0.15, Math.min(12, MAP.s)); var hw = FB ? W2 / 2 / MAP.s : 0, hh = FB ? H2 / 2 / MAP.s : 0; MAP.x = Math.max(FW[0] + hw, Math.min(FW[2] - hw, MAP.x)); MAP.y = Math.max(FW[1] + hh, Math.min(FW[3] - hh, MAP.y)); var S = MAP.s, X = function (m) { return (m[0] - MAP.x) * S + W2 / 2; }, Y = function (m) { return (m[1] - MAP.y) * S + H2 / 2; }, V = MAP.view, onPhoto = V === 'photo';
    if (glide(d, W2, H2, S, X, Y, V, NOW)) { if (MORE) MAP.dirty = 1; return; }
    cx.setTransform(d, 0, 0, d, 0, 0); cx.fillStyle = V === 'photo' ? '#3A4239' : V === 'plan' ? '#F3F4EE' : '#E7ECE4'; cx.fillRect(0, 0, W2, H2);
    /* the first moments: only paper until the laser's trees (and on TERRAIN its drawing) are in, so the map comes in once, whole, and does not jump */
    if (!MAP.t0) MAP.t0 = NOW; if (NOW - MAP.t0 < 4000 && LID !== null && (!LID || !LID.ok || (V === 'land' && LID.gb && !LID.ai && !LID.aiF))) { MAP.dirty = 1; return; } if (!MAP.in0) { MAP.in0 = NOW; if (V !== 'land' || !LID || !LID.aiT || NOW - LID.aiT > 500) LID && (LID.aiT = NOW); }
    if (V === 'plan') { var gs = S < 0.5 ? 100 : 50, gx0 = Math.floor((MAP.x - W2 / 2 / S) / gs) * gs, gy0 = Math.floor((MAP.y - H2 / 2 / S) / gs) * gs; cx.beginPath(); for (var gx = gx0; X([gx, 0]) < W2; gx += gs) { cx.moveTo(Math.round(X([gx, 0])) + 0.5, 0); cx.lineTo(Math.round(X([gx, 0])) + 0.5, H2); } for (var gy = gy0; Y([0, gy]) < H2; gy += gs) { cx.moveTo(0, Math.round(Y([0, gy])) + 0.5); cx.lineTo(W2, Math.round(Y([0, gy])) + 0.5); } cx.strokeStyle = 'rgba(20,33,26,.07)'; cx.lineWidth = 1; cx.stroke(); }
    /* the land, its heights and the paths follow the eye: looked at more than 450 m from where they were made, they are made again there */
    if (Math.hypot(MAP.x - MAP.fc[0], MAP.y - MAP.fc[1]) > 450 && S > 0.3 && !MAP.anim) { MAP.fc = [Math.round(MAP.x / 100) * 100, Math.round(MAP.y / 100) * 100]; if (MAP.field && !MAP.field.none) MAP.old = MAP.field; MAP.field = null; terrain(); osm(); }
    var tilesN = onPhoto ? photo(W2, H2, S, X, Y) : 0; if (onPhoto) tilesN += air(W2, H2, S, d); if (YV && onPhoto) { SHN = null; MAP.dots = []; scaleBar(S, onPhoto); if (MORE) MAP.dirty = 1; return; } var F = MAP.field && !MAP.field.none ? MAP.field : MAP.field ? null : MAP.old || null; if (!MAP.field) { if (!(LID && (LID.ok ? LID.ci : 1))) fieldSoon(); } else MAP.old = null;
    var PL = LID && LID.gr && (HID.lidar ? LID.bi : LID.ai), ART = V === 'land' && !!PL; if (V === 'land' && !ART) landBase(cx, X, Y, S, W2, H2, F); if (ART) { cx.fillStyle = '#E8ECE2'; cx.fillRect(0, 0, W2, H2); var aa = Math.min(1, (NOW - (LID.aiT || 0)) / 600); if (aa < 1) MORE = 1; if (farmLand(cx, X, Y, S, W2, H2, d, NOW)) MORE = 1; cx.save(); if (FM.a >= 1) farmClip(cx, X, Y); /* its own drawing far out; close to, where that would blur, the sharp ground of the whole farm comes through */ var sh = !HID.lidar && FM.a >= 1 && +cv.dataset.farm ? Math.max(0, Math.min(1, (S * d - 1.3) / 0.9)) : 0; cv.dataset.sharp = sh.toFixed(2); cx.globalAlpha = aa * (1 - sh); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high'; if (sh < 1) cx.drawImage(PL, X([LID.gr[0], 0]), Y([0, LID.gr[1]]), LID.gr[2] * S, LID.gr[3] * S); cx.restore(); if (window.AIR && !HID.lidar) window.AIR.grain(cx, W2, H2, d, S, X([0, 0]), Y([0, 0])); }
    var LC = !HID.contours && V !== 'photo' && LID && LID.ci && LID.gr; if (LC) { cx.save(); if (FM.a >= 1 && V === 'land') farmClip(cx, X, Y); cx.globalAlpha = V === 'plan' ? 0.8 : 1; cx.imageSmoothingEnabled = true; cx.drawImage(LID.ci, X([LID.gr[0], 0]), Y([0, LID.gr[1]]), LID.gr[2] * S, LID.gr[3] * S); cx.restore(); }
    if (V !== 'photo' && !ART && !HID.lidar && LID && LID.gi && LID.gr) { cx.save(); var EG0 = edgeOf(); if (EG0) { cx.beginPath(); EG0.forEach(function (p, i) { cx[i ? 'lineTo' : 'moveTo'](X(p), Y(p)); }); cx.closePath(); cx.clip(); } cx.globalCompositeOperation = 'multiply'; cx.globalAlpha = V === 'land' ? 0.9 : 0.3; cx.imageSmoothingEnabled = true; cx.drawImage(LID.gi, X([LID.gr[0], 0]), Y([0, LID.gr[1]]), LID.gr[2] * S, LID.gr[3] * S); cx.restore(); }
    if (farmLines(cx, X, Y, S, V, NOW)) MORE = 1;
    paintBoard(cx, X, Y, S, MAP.mode === 'ref');
    var line = function (g, close) { cx.beginPath(); g.forEach(function (p, i) { var m = toM(p[0], p[1]); cx[i ? 'lineTo' : 'moveTo'](X(m), Y(m)); }); if (close) cx.closePath(); };
    var ink = onPhoto ? 'rgba(255,255,255,' : 'rgba(20,33,26,';
    if (V !== 'photo') (MAP.ground || []).forEach(function (e) { var t = e.t, g = e.g, closed = g.length > 2 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1]; if (HID.areas) return;
      if (closed && (t.natural === 'wood' || t.landuse === 'forest' || t.natural === 'scrub')) { if (V === 'land' && ((F && F.cover && S < 1.2) || ART)) return; line(g, 1); cx.fillStyle = V === 'land' ? 'rgba(150,176,140,.75)' : 'rgba(47,74,54,.10)'; cx.fill(); } });
    /* the contours: all of them on TERRAIN, every fifth on the photograph and the plan, each with its height now and then */
    if (F && F.lines && !ART && !LC && !HID.contours && !(LID && LID.ci)) { var every = V === 'land'; cx.lineJoin = 'round'; [0, 1].forEach(function (mj) { cx.beginPath(); F.lines.forEach(function (q) { if (q.m !== !!mj || (!q.m && (!every || S < 0.35))) return; q.p.forEach(function (m, i) { cx[i ? 'lineTo' : 'moveTo'](X(m), Y(m)); }); });
        cx.strokeStyle = onPhoto ? (mj ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.3)') : V === 'land' ? (mj ? 'rgba(60,52,40,.34)' : 'rgba(60,52,40,.16)') : mj ? 'rgba(60,52,40,.62)' : 'rgba(60,52,40,.30)'; cx.lineWidth = mj ? 1.1 : 0.6; cx.stroke(); });
      cx.font = '500 10px Plex, ui-monospace, monospace'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; var used = [];
      F.lab.forEach(function (l) { var x = X(l.p), y = Y(l.p); if (x < 20 || y < (MAP.barB || 62) + 48 || x > W2 - 20 || y > H2 - 120 || used.some(function (u) { return Math.abs(u[0] - x) < 110 && Math.abs(u[1] - y) < 70; })) return; used.push([x, y]);
        var a = l.a; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; cx.save(); cx.translate(x, y); cx.rotate(a); halo(cx, Math.round(l.h) + '', 0, 0, onPhoto, onPhoto ? '#EEF1EC' : 'rgba(60,52,40,.9)'); cx.restore(); });
      cx.textBaseline = 'alphabetic'; }
    /* about the pinetum the farm's own drawing has the roads and the water: the open map's lines are left out there */
    (MAP.ground || []).forEach(function (e) { var t = e.t, g = e.g; if (FM.a >= 1 && V !== 'photo' && !/pinetum/i.test(t.name || '') && farmHas(e)) return; if (HID.paths && (t.highway || t.barrier)) return; if (t.highway && LID && LID.road && /renfrew/i.test(t.name || '')) return; if (HID.areas && (t.waterway || t.natural === 'water')) return; if (g.length === 1) { if (t.natural === 'tree' && !onPhoto && !ART) { var m = toM(g[0][0], g[0][1]); cx.beginPath(); cx.arc(X(m), Y(m), 2.5, 0, 7); cx.fillStyle = 'rgba(47,74,54,.45)'; cx.fill(); } return; }
      if (/pinetum/i.test(t.name || '') && g.length > 2) { if (edgeOf()) return; line(g, 1); cx.strokeStyle = ink + '.9)'; cx.lineWidth = 1.2; cx.setLineDash([10, 3, 2, 3]); cx.stroke(); cx.setLineDash([]); return; }
      if (t.waterway || t.natural === 'water') { line(g, t.natural === 'water'); if (V === 'land' && t.natural === 'water') { cx.fillStyle = '#BCD0CB'; cx.fill(); } cx.strokeStyle = onPhoto ? 'rgba(220,230,225,.8)' : V === 'land' ? '#9DB8B1' : '#8FA69A'; cx.lineWidth = t.waterway === 'river' ? 4 : 2; cx.stroke(); }
      else if (t.highway && V === 'land') { line(g); var bg = /^(primary|secondary|tertiary|unclassified|residential|service)$/.test(t.highway), pw = bg ? 4.5 : Math.max(1.4, Math.min(4, 1.8 * S)); cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(74,60,40,.4)'; cx.lineWidth = pw + 1.8; cx.stroke(); cx.strokeStyle = '#FBF8EE'; cx.lineWidth = pw; cx.stroke(); cx.lineCap = 'butt'; }
      else if (t.highway) { line(g); var big = /^(primary|secondary|tertiary|unclassified|residential|service)$/.test(t.highway); cx.strokeStyle = ink + (onPhoto ? '.85)' : big ? '1)' : '.7)'); cx.lineWidth = big ? 2.4 : 1; cx.setLineDash(big ? [] : [3, 3]); cx.stroke(); cx.setLineDash([]); }
      else if (t.barrier) { line(g); cx.strokeStyle = ink + '.6)'; cx.lineWidth = 2; cx.lineCap = 'round'; cx.setLineDash([0, 5]); cx.stroke(); cx.setLineDash([]); cx.lineCap = 'butt'; } });
    var NP = paintPaths(cx, X, Y, S, V);
    if (!HID.lidar && paintCrowns(cx, X, Y, S, V, W2, H2, NOW)) MORE = 1;
    /* close in, the sharp crowns would hide the ways: they are laid over again, a little see-through where trees stand over them */
    if (ART && !HID.lidar && S > 2.4) { cx.save(); cx.globalAlpha = 0.85 * Math.min(1, (S - 2.4) / 2.6); paintPaths(cx, X, Y, S, V); cx.restore(); }
    paintArch(cx, X, Y, S, onPhoto);
    /* outside the pinetum the world fades to the paper; its edge a fine double line, drawn in from the road on the way in */
    var EG = edgeOf(); if (EG) { var va = (S < 0.9 ? 0.62 : S < 2 ? 0.45 : 0.3) * (V === 'land' ? 0.7 : 1) * (FM.ok ? 1 - FM.a * (1 - Math.max(0, Math.min(1, (S - 0.14) / 0.3)) * 0.7) : 1), ig = MAP.intro ? Math.min(1, (NOW - MAP.intro) / 700) : 1; cx.beginPath(); cx.rect(0, 0, W2, H2); EG.forEach(function (p, i) { cx[i ? 'lineTo' : 'moveTo'](X(p), Y(p)); }); cx.closePath(); cx.fillStyle = onPhoto ? 'rgba(30,36,32,' + (va * 0.95 * ig).toFixed(3) + ')' : V === 'plan' ? 'rgba(243,244,238,' + (va * ig).toFixed(3) + ')' : 'rgba(230,235,221,' + (va * ig).toFixed(3) + ')'; cx.fill('evenodd');
      var per = 0; EG.forEach(function (p, i) { var q = EG[(i + 1) % EG.length]; per += Math.hypot(q[0] - p[0], q[1] - p[1]) * S; }); var OI = LID && LID.em && LID.oi, run = function (a, b) { cx.beginPath(); for (var i = a; i <= b; i++) { var p = EG[i % EG.length]; cx[i > a ? 'lineTo' : 'moveTo'](X(p), Y(p)); } }, wd = Math.max(1.25, Math.min(2.1, 1 + S * 0.22)), pale = onPhoto ? 'rgba(20,33,26,.5)' : 'rgba(250,251,247,.8)', dark = onPhoto ? 'rgba(238,241,236,.95)' : 'rgba(20,33,26,.8)'; cx.lineJoin = 'round'; run(OI ? OI[1] : 0, OI ? EG.length + OI[0] : EG.length); if (ig < 1) { cx.setLineDash([per * ig, per]); MORE = 1; }
      cx.strokeStyle = pale; cx.lineWidth = wd + 2.9; cx.stroke(); cx.strokeStyle = dark; cx.lineWidth = wd; cx.stroke(); cx.setLineDash([]); if (ig === 1) posts(cx, S, dark); if (OI && ig === 1) { run(OI[0], OI[1]); cx.setLineDash([5, 5]); cx.strokeStyle = pale; cx.lineWidth = wd + 2.2; cx.stroke(); cx.strokeStyle = dark; cx.lineWidth = wd; cx.stroke(); cx.setLineDash([]); } }
    farmGates(cx, X, Y, S, V, W2, H2);
    paintFeat(cx, X, Y, onPhoto, S);
    /* the area the trees cover */
    var placed = here(), H = hull(placed.map(function (r) { return toM(r.lat, r.lon); })), ha = 0;
    if (H) { ha = haOf(H); } if (H && V === 'plan' && !HID.areas) { cx.beginPath(); H.forEach(function (p, i) { cx[i ? 'lineTo' : 'moveTo'](X(p), Y(p)); }); cx.closePath(); cx.lineJoin = 'round'; cx.strokeStyle = onPhoto ? 'rgba(255,255,255,.10)' : 'rgba(47,74,54,.08)'; cx.strokeStyle = ink + '.45)'; cx.lineWidth = 1; cx.setLineDash([1, 3]); cx.stroke(); cx.setLineDash([]); }
    /* the way walked */
    [TRK].concat(Object.keys(OTRK).map(function (k) { return OTRK[k]; })).forEach(function (T2, ti) { if (HID.paths || !Array.isArray(T2) || T2.length < 2) return; cx.beginPath(); var lastT = 0; T2.forEach(function (p, i) { var m = toM(p[0], p[1]); cx[i && p[2] - lastT < 300 ? 'lineTo' : 'moveTo'](X(m), Y(m)); lastT = p[2]; }); cx.strokeStyle = onPhoto ? 'rgba(255,255,255,' + (ti ? '.3)' : '.55)') : 'rgba(20,33,26,' + (ti ? '.18)' : '.35)'); cx.lineWidth = 1.5; cx.lineCap = 'round'; cx.setLineDash([2, 3]); cx.stroke(); cx.setLineDash([]); cx.lineCap = 'butt'; });
    var me = G.at; if (me) { var mm = toM(me.lat, me.lon); cx.beginPath(); cx.arc(X(mm), Y(mm), Math.max(4, me.acc * S), 0, 7); cx.fillStyle = onPhoto ? 'rgba(255,255,255,.18)' : 'rgba(20,33,26,.08)'; cx.fill(); cx.beginPath(); cx.arc(X(mm), Y(mm), 6, 0, 7); cx.fillStyle = '#EEF1EC'; cx.fill(); cx.strokeStyle = '#14211A'; cx.lineWidth = 3; cx.stroke(); }
    /* the trees: true point, a line out to its dot if it had to move, the dot in its family's colour, its number once close enough */
    var R = S > 2 ? 7 : 5.5, P = placed.filter(function (r) { return !MAP.fam[famOf(r.l)]; }).map(function (r) { var m = posOf(r); return { r: r, x0: X(m), y0: Y(m), x: X(m), y: Y(m) }; }).filter(function (p) { return !HID.trees && p.x > -40 && p.y > -40 && p.x < W2 + 40 && p.y < H2 + 40; });
    /* a finger resting is not a map moving: trees on one spot stay fanned out under it */
    if (!(MAP.gest && MAP.gestT && NOW - MAP.gestT < 110)) layout(P, R); MAP.dots = P; var shifted = 0;
    P.forEach(function (p) { var r = p.r; if (r.acc && r.src === 'gps' && r.acc * S > 10) { cx.beginPath(); cx.arc(p.x0, p.y0, r.acc * S, 0, 7); cx.fillStyle = onPhoto ? 'rgba(255,255,255,.08)' : 'rgba(47,74,54,.06)'; cx.fill(); }
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > 1.5) { shifted++; cx.beginPath(); cx.moveTo(p.x0, p.y0); cx.lineTo(p.x, p.y); cx.strokeStyle = ink + '.7)'; cx.lineWidth = 1; cx.stroke(); cx.beginPath(); cx.arc(p.x0, p.y0, 1.6, 0, 7); cx.fillStyle = ink + '1)'; cx.fill(); } });
    cx.font = '500 10px Plex, ui-monospace, monospace'; cx.textAlign = 'left'; cx.textBaseline = 'middle'; var boxes = [];
    P.forEach(function (p) { var r = p.r, dim = MAP.focus && r.l !== MAP.focus, sel = r.id === MAP.sel || r.id === CUR || r.id === MAP.pid; cx.globalAlpha = dim ? 0.3 : 1;
      var th = onPhoto && S > 1.4 && r.ph && r.ph[0] && thumb(r.ph[0].id); cx.beginPath(); cx.arc(p.x, p.y, th ? R + 6 : sel ? R + 2.5 : R, 0, 7);
      if (th) { cx.save(); cx.clip(); cx.drawImage(th, p.x - R - 6, p.y - R - 6, 2 * R + 12, 2 * R + 12); cx.restore(); cx.beginPath(); cx.arc(p.x, p.y, R + 6, 0, 7); } else if (onPhoto) { cx.fillStyle = 'rgba(238,241,236,.18)'; cx.fill(); } else { cx.fillStyle = V === 'land' ? '#2F4A36' : FAM[famOf(r.l)]; cx.fill(); }
      cx.strokeStyle = sel && !onPhoto ? '#14211A' : '#EEF1EC'; cx.lineWidth = sel ? 2.5 : onPhoto ? 2.2 : 1.5; cx.stroke(); if (onPhoto && !sel) { cx.beginPath(); cx.arc(p.x, p.y, R + 1.5, 0, 7); cx.strokeStyle = 'rgba(20,33,26,.85)'; cx.lineWidth = 1; cx.stroke(); }
      if (!r.l) { cx.fillStyle = '#EEF1EC'; cx.fillText('?', p.x - 3, p.y + 0.5); }
      if (!HID.labels && (S > 1.1 || sel || (MAP.focus && !dim)) && (r.no || r.l)) { var tx = V === 'plan' && r.no && r.l ? r.no + ' ' + shortName(r.l) : r.no || shortName(r.l), w = cx.measureText(tx).width + 6, bx = p.x + R + 3, by = p.y - 7;
        if (!boxes.some(function (b) { return bx < b[0] + b[2] && bx + w > b[0] && by < b[1] + 14 && by + 14 > b[1]; })) { boxes.push([bx, by, w]); halo(cx, tx, bx + 3, p.y + 0.5, onPhoto); } }
      cx.globalAlpha = 1; });
    /* a tree tapped: its own kind light up across the pinetum, the nearest first */
    var KN = MAP.kin; if (KN) { var live = 0; P.forEach(function (p) { if (p.r.l !== KN.l || p.r.id === KN.id) return; var m = posOf(p.r), at = NOW - KN.t - 180 - Math.min(1400, Math.hypot(m[0] - KN.m[0], m[1] - KN.m[1]) * 4); if (at < 900) live = 1; if (at < 0 || at > 900) return; var q = at / 900; cx.beginPath(); cx.arc(p.x, p.y, R + 2 + 16 * (1 - Math.pow(1 - q, 3)), 0, 7); cx.strokeStyle = onPhoto ? 'rgba(238,241,236,' + (0.95 * (1 - q)).toFixed(3) + ')' : 'rgba(20,33,26,' + (0.85 * (1 - q)).toFixed(3) + ')'; cx.lineWidth = 2; cx.stroke(); }); if (live) MORE = 1; else MAP.kin = null; }
    cx.textBaseline = 'alphabetic'; paintStops(cx, X, Y);
    cx.font = '400 11px Pop, system-ui, sans-serif'; cx.textAlign = 'left'; cx.textBaseline = 'middle'; (MAP.flab || []).forEach(function (q) { var w = cx.measureText(q[0]).width + 6, bx = q[1], by = q[2]; if (boxes.some(function (b) { return bx < b[0] + b[2] && bx + w > b[0] && by < b[1] + 14 && by + 14 > b[1]; })) return; boxes.push([bx, by, w]);
      halo(cx, q[0], bx + 3, by + 7.5, onPhoto); }); cx.textBaseline = 'alphabetic';
    var foot = ['#dock', '#dw', '#pl .plp', '#rfp', '#pk', '#yl'].reduce(function (m, q) { var e = $(q), r = e && e.getBoundingClientRect(); return r && r.height ? Math.min(m, r.top) : m; }, H2) - 10; if (D.body.classList.contains('keyon')) foot = -99; scaleBar(S, onPhoto, foot); cx.fillStyle = onPhoto ? '#EEF1EC' : '#14211A'; cx.textAlign = 'left'; cx.font = '500 10px Plex, ui-monospace, monospace';
    if (onPhoto) { cx.font = '500 9px Plex, ui-monospace, monospace'; cx.fillStyle = 'rgba(238,241,236,.75)'; cx.textAlign = 'right'; cx.fillText('© ESRI', W2 - 12, foot - 13); cx.textAlign = 'left'; }
    var sp = {}; placed.forEach(function (r) { if (r.l) sp[r.l] = 1; });
    stText(placed); var eh = EG ? haOf(EG) : 0;
    MAP.facts = [eh ? eh.toFixed(1) + ' HA' : ha ? (ha >= 0.1 ? ha.toFixed(1) + ' HA' : Math.round(ha * 1e4) + ' M²') : '', LID && LID.ok ? LID.c.length + ' ' + say('CROWNS') : '', LID && LID.hi ? Math.round(LID.lo) + '–' + Math.round(LID.hi) + ' M' : F ? Math.round(F.lo) + '–' + Math.round(F.hi) + ' M' : '', LC || ART ? say('CONTOURS') + ' 1 M' : F && F.lines && V !== 'photo' ? say('CONTOURS') + ' ' + MAP.iv + ' M' : ''].filter(Boolean).join(' · ');
    if (!$('#lg').hidden) { var lf = $('#lg .lgfx'); if (lf && lf.textContent !== MAP.facts) lf.textContent = MAP.facts; }
    var mp = $('#mp'); mp.dataset.tiles = tilesN; mp.dataset.field = F && F.img ? '1' : ''; mp.dataset.dots = P.length; mp.dataset.shifted = shifted; mp.dataset.view = V; mp.dataset.s = S.toFixed(5); mp.dataset.plate = ART ? (PL === LID.bi ? 'bare' : 'art') : ''; mp.dataset.paths = NP || 0; mp.dataset.crowns = LID && LID.ok ? LID.c.length : 0; SHN = { x: MAP.x, y: MAP.y, s: S, v: V, w: cv.width, h: cv.height }; if (MORE) MAP.dirty = 1; }

  /* ───────── the pinetum from the air by laser (LINZ's LiDAR, 1 m, 2025): every crown with its height and shape, the pinetum's own edge, the
     ground lit from the north-west. Kept with the page for no signal ───────── */
  var LID = null, LIDK = '', LATE = [];
  function lidar() { if (LID) return LID; LID = { c: [], by: {}, ok: 0 };
    fetch('/pinetum-lidar.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (!j || !Array.isArray(j.crowns) || !j.crowns.length) { LID = null; return; }
      LID.c = j.crowns.map(function (q) { var c = { id: q[0], la: q[1], lo: q[2], h: q[3], rr: q[4] }; c.rm = c.rr.reduce(function (a, b) { return a + b; }, 0) / c.rr.length; LID.by[c.id] = c; return c; });
      LID.edge = Array.isArray(j.edge) && j.edge.length > 2 ? j.edge : null; LID.paths = Array.isArray(j.paths) ? j.paths : []; LID.road = Array.isArray(j.road) && j.road.length > 1 ? j.road : null; LID.gb = j.ground; LID.open = Array.isArray(j.open) ? j.open : null; LID.lo = j.lo; LID.hi = j.hi; LID.ok = 1; LIDK = ''; WL = null; NET = null;
      if (LID.gb) { var im = new Image(); im.onload = function () { LID.gi = im; MAP.dirty = 1; }; LATE.push(function () { im.src = '/pinetum-ground.jpg'; bi.src = '/pinetum-bare.webp'; }); var ai = new Image(); ai.onload = function () { createImageBitmap(ai).then(function (b) { LID.ai = b; LID.aiT = Date.now(); MAP.dirty = 1; LATE.forEach(function (f) { f(); }); }); }; ai.onerror = function () { LID.aiF = 1; MAP.dirty = 1; }; ai.src = '/pinetum-art.webp'; var bi = new Image(); bi.onload = function () { LID.bi = bi; if (!LID.aiT) LID.aiT = Date.now(); MAP.dirty = 1; }; var ci = new Image(); ci.onload = function () { createImageBitmap(ci).then(function (b) { LID.ci = b; MAP.dirty = 1; }); }; ci.src = '/pinetum-contours.png'; }
      tagged(j.known); MAP.dirty = 1; if (MAP.wantFit && !MAP.touched) fitAll(true); }).catch(function () { LID = null; }); return LID; }
  /* trees whose own metal tag has been read on the ground: met already, for everyone; a later word on one of them (or its removal) stands over this */
  function tagged(L) { if (!Array.isArray(L) || PAST) return; var at = Date.UTC(2026, 11, 26); MERGING = 1; try { merge({ records: L.filter(function (q) { return !recOf('tag-' + q[0]); }).map(function (q) { return { id: 'tag-' + q[0], by: 'TAG', l: q[1], no: q[2], note: q[3], at: at, ed: at, lat: q[4], lon: q[5], acc: 1, src: 'lidar', cr: q[0], ph: [] }; }) }); } finally { MERGING = 0; } draw(); }
  /* the crowns in the map's metres (again only when the middle moves), a 10 m grid to find one by, the gate side the way in */
  function lidM() { if (!LID || !LID.ok) return; frame(); var k = C0[0] + ',' + C0[1]; if (LIDK === k) return; LIDK = k; LID.grid = {}; LK = {};
    var cxb = {}; (PAST ? PAST.cx || [] : CX).forEach(function (o) { if (o && o.id) cxb[o.id] = o; });
    LID.c.forEach(function (c) { if (c.la0 == null) { c.la0 = c.la; c.lo0 = c.lo; c.rr0 = c.rr; } var o = cxb[c.id], k = o && +o.k > 0 ? +o.k : 1; c.x = o && o.x ? 1 : 0; c.la = o && o.la != null ? +o.la : c.la0; c.lo = o && o.lo != null ? +o.lo : c.lo0; c.rr = k === 1 ? c.rr0 : c.rr0.map(function (r) { return r * k; }); c.rm = c.rr.reduce(function (a, b) { return a + b; }, 0) / c.rr.length;
      c.m = toM(c.la, c.lo); if (c.x) return; var gk = Math.floor(c.m[0] / 10) + ',' + Math.floor(c.m[1] / 10); (LID.grid[gk] = LID.grid[gk] || []).push(c); });
    LID.em = LID.edge ? LID.edge.map(function (p) { return toM(p[0], p[1]); }) : null; LID.oi = LID.edge && LID.open && LID.open.length > 1 ? [LID.open[0], LID.open[LID.open.length - 1]].map(function (o) { for (var i = 0; i < LID.edge.length; i++) if (LID.edge[i][0] === o[0] && LID.edge[i][1] === o[1]) return i; return -1; }) : null; if (LID.oi && (LID.oi[0] < 0 || LID.oi[1] <= LID.oi[0])) LID.oi = null; LID.pm = (LID.paths || []).map(function (g) { return g.map(function (p) { return toM(p[0], p[1]); }); }); LID.rm = LID.road ? LID.road.map(function (p) { return toM(p[0], p[1]); }) : null; if (LID.gb) { var a = toM(LID.gb[0], LID.gb[1]), b = toM(LID.gb[2], LID.gb[3]); LID.gr = [a[0], a[1], b[0] - a[0], b[1] - a[1]]; }
    var gt = (LID.em || LID.c.map(function (c) { return c.m; })).reduce(function (a, b) { return b[1] > a[1] ? b : a; }); LID.gate = gt; LID.span = Math.max.apply(0, LID.c.map(function (c) { return Math.hypot(c.m[0] - gt[0], c.m[1] - gt[1]); })) || 1; }
  var rAt = function (c, a) { var n = c.rr.length, f = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / (2 * Math.PI) * n, i = Math.floor(f) % n, t = f - Math.floor(f); return c.rr[i] * (1 - t) + c.rr[(i + 1) % n] * t; };
  /* the crown at a place: the one it stands inside, else the nearest top within tol metres */
  function crownAtW(w, tol) { if (!LID || !LID.ok || !LID.grid) return null; var gx = Math.floor(w[0] / 10), gy = Math.floor(w[1] / 10), best = null, bs = 1e9;
    for (var i = -2; i <= 2; i++) for (var j = -2; j <= 2; j++) (LID.grid[(gx + i) + ',' + (gy + j)] || []).forEach(function (c) { var dx = w[0] - c.m[0], dy = w[1] - c.m[1], d = Math.hypot(dx, dy), r = rAt(c, Math.atan2(-dy, dx)), sc = d <= r ? d / r : d <= tol ? 1 + d / tol : 1e9; if (sc < bs) { bs = sc; best = c; } });
    return best; }
  /* a tree met, on its crown: the crown it was named on, else the one its place falls in (or a top within 5 m) */
  var LK = {};
  function linkOf(r) { if (!LID || !LID.ok || !LID.grid || r.lat == null) return null; if (r.cr && LID.by[r.cr]) return LID.by[r.cr]; var k = r.lat + ',' + r.lon, h = LK[r.id]; if (h && h.k === k) return h.c;
    var c = crownAtW(toM(r.lat, r.lon), 5); LK[r.id] = { k: k, c: c }; return c; }
  var posOf = function (r) { var c = linkOf(r); return c && c.m ? c.m : toM(r.lat, r.lon); };
  /* each crown's tree met, if any: the named one first */
  function crownRecs() { var o = {}; here().forEach(function (r) { var c = linkOf(r); if (c && (!o[c.id] || (!o[c.id].l && r.l))) o[c.id] = r; }); return o; }
  var mix = function (a, b, t) { var p = function (h, i) { return parseInt(h.substr(1 + i * 2, 2), 16); }; return 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(p(a, i) + (p(b, i) - p(a, i)) * t); }).join(',') + ')'; };
  /* CLOSE IN, SHARP: past what the drawing holds (2 px a metre), each crown the laser found is drawn again crisp at any closeness, in the
     drawing's own colour at that crown, its foliage in clumps lit from the north-west, its edge and its shadow; the ground takes a fine grain */
  var HDC = {}, HDN = 0, GRN = null;
  function hdCols() { if (!LID || !LID.ai || LID.colOk || !LID.gr) return; LID.colOk = 1; try { var W = LID.ai.naturalWidth || LID.ai.width, H = LID.ai.naturalHeight || LID.ai.height, cv0 = D.createElement('canvas'); cv0.width = W; cv0.height = H; var g0 = cv0.getContext('2d'); g0.drawImage(LID.ai, 0, 0); var px = g0.getImageData(0, 0, W, H).data, gr = LID.gr;
      LID.c.forEach(function (c) { var m = toM(c.la0 != null ? c.la0 : c.la, c.lo0 != null ? c.lo0 : c.lo), cx0 = (m[0] - gr[0]) / gr[2] * W, cy0 = (m[1] - gr[1]) / gr[3] * H, rp = Math.max(1, (c.rm || 2) * 0.45 * W / gr[2]), t = [0, 0, 0], n = 0;
        for (var k = 0; k < 9; k++) { var a = k / 9 * 6.283, rr = k ? rp : 0, x = Math.round(cx0 + Math.cos(a) * rr), y = Math.round(cy0 + Math.sin(a) * rr); if (x < 0 || y < 0 || x >= W || y >= H) continue; var i = (y * W + x) * 4; t[0] += px[i]; t[1] += px[i + 1]; t[2] += px[i + 2]; n++; }
        c.col = n ? [t[0] / n, t[1] / n, t[2] / n] : null; }); } catch (e) { /* drawn in a plain green */ } }
  var hsh = function (s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  var rgb = function (c, k) { var f = function (v) { return Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)))); }; return 'rgb(' + f(c[0]) + ',' + f(c[1]) + ',' + f(c[2]) + ')'; };
  function hdSprite(c, R) { var Rb = Math.pow(2, Math.round(Math.log(Math.max(4, R)) / Math.LN2 * 3) / 3), key = c.id + '|' + Rb.toFixed(1) + '|' + (c.rr[0] || 0).toFixed(2); var sp = HDC[key]; if (sp) return sp;
    if (++HDN > 1400) { HDC = {}; HDN = 1; } var f = Rb / (c.rm || 1), n = c.rr.length, mx = Math.max.apply(0, c.rr) * f, sz = Math.ceil(mx * 2.6 + 10), o = sz / 2, cv1 = D.createElement('canvas'); cv1.width = cv1.height = sz; var g = cv1.getContext('2d');
    var col = c.col || [96, 140, 104], hgt = Math.max(0, Math.min(1, (c.h - 4) / 32)), base = [col[0] * (1.02 - hgt * 0.12), col[1] * (1.02 - hgt * 0.1), col[2] * (1.02 - hgt * 0.12)];
    var pts = c.rr.map(function (r, i) { var a = i / n * Math.PI * 2; return [o + Math.cos(a) * r * f, o - Math.sin(a) * r * f]; }), md = function (i) { var a = pts[i % n], b = pts[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    var path = function () { var m0 = md(n - 1); g.beginPath(); g.moveTo(m0[0], m0[1]); for (var i = 0; i < n; i++) { var mm = md(i); g.quadraticCurveTo(pts[i][0], pts[i][1], mm[0], mm[1]); } g.closePath(); };
    /* a soft dome under it, then the foliage as many small dabs each lit by where it sits on the dome (north-west light), darker deep in and at the edge */
    g.save(); g.translate(o, o); g.scale(0.93, 0.93); g.translate(-o, -o); path(); var bg = g.createRadialGradient(o - Rb * 0.3, o - Rb * 0.35, Rb * 0.1, o, o, Rb * 1.1); bg.addColorStop(0, rgb(base, 0.04)); bg.addColorStop(1, rgb(base, -0.32)); g.fillStyle = bg; g.fill(); g.restore();
    var seed = hsh(c.id), rnd = function () { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }, area = Math.PI * Math.pow(c.rm || 2, 2), N = Math.max(12, Math.min(320, Math.round(area * 5), Math.round(Math.pow(Rb / 1.5, 2)))), dm = Math.max(1.1, Math.min(Rb * 0.3, Math.sqrt(area / N) * 0.85 * f)), D0 = [];
    for (var k = 0; k < N; k++) { var a = rnd() * 6.283, u = Math.sqrt(rnd()), ri = c.rr[Math.floor(((a / 6.283) * n) % n)] * f * (0.98 + rnd() * 0.08), x = Math.cos(a) * ri * u, y = -Math.sin(a) * ri * u, rr2 = Math.min(1, u * u), nz = Math.sqrt(1 - rr2 * 0.85), nx = x / (ri || 1), ny = y / (ri || 1);
      var sh = 0.55 + 0.45 * (-nx * 0.55 - ny * 0.6 + nz * 0.58), ao = 0.7 + 0.3 * nz, v = (sh * ao - 0.55) * 0.7 + (rnd() - 0.5) * 0.1; D0.push([o + x, o + y, dm * (0.65 + rnd() * 0.6), v]); }
    D0.sort(function (p, q) { return p[1] - q[1]; });
    D0.forEach(function (p) { g.fillStyle = rgb(base, Math.max(-0.5, Math.min(0.32, p[3] - 0.1))); g.globalAlpha = 0.28; g.beginPath(); g.arc(p[0] + p[2] * 0.3, p[1] + p[2] * 0.35, p[2], 0, 7); g.fill(); g.globalAlpha = 0.92; g.fillStyle = rgb(base, Math.max(-0.45, Math.min(0.36, p[3]))); g.beginPath(); g.arc(p[0], p[1], p[2] * 0.82, 0, 7); g.fill(); }); g.globalAlpha = 1;
    sp = HDC[key] = { cv: cv1, o: o, f: Rb }; return sp; }
  function hdGrain() { if (GRN) return GRN; var c0 = D.createElement('canvas'); c0.width = c0.height = 256; var g = c0.getContext('2d'), seed = 7, rnd = function () { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, 256, 256); for (var i = 0; i < 2600; i++) { var x = rnd() * 256, y = rnd() * 256, v = Math.round(128 + (rnd() - 0.5) * 70), a = rnd() * 6.283, l = 1.5 + rnd() * 4; g.strokeStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.lineWidth = 0.6 + rnd() * 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    GRN = c0; return GRN; }
  function paintHD(g, X, Y, S, K, W2, H2) { var t = Math.max(0, Math.min(1, (S - 2.4) / 2.6)); if (t <= 0) return; hdCols(); var dp = DPR();
    if (typeof DOMMatrix === 'function') { var pt = g.createPattern(hdGrain(), 'repeat'); if (pt && pt.setTransform) { var k = S * 6 / 256; pt.setTransform(new DOMMatrix([k, 0, 0, k, X([0, 0]), Y([0, 0])])); g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.55 * t; g.fillStyle = pt; g.fillRect(0, 0, W2, H2); g.restore(); } }
    g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.14 * t; g.fillStyle = 'rgb(20,33,26)'; if ('filter' in g) g.filter = 'blur(' + Math.min(8, Math.max(1, S * 0.5)).toFixed(1) + 'px)'; g.beginPath(); K.forEach(function (q) { var c = q.c, Lh = Math.min(16, c.h * 0.15 * S) * q.k, x = X(c.m) + 0.34 * Lh, y = Y(c.m) + 0.94 * Lh, rx = c.rm * S * q.k; g.moveTo(x + rx, y); g.ellipse(x, y, rx * 1.02, rx * 0.98, 0, 0, 7); }); g.fill(); g.restore();
    g.save(); g.globalAlpha = t; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; K.forEach(function (q) { var c = q.c, R = (c.rm || 1) * S * q.k * dp; if (R < 2) return; var sp = hdSprite(c, R), sc = R / sp.f / dp, x = X(c.m), y = Y(c.m); g.drawImage(sp.cv, x - sp.o * sc, y - sp.o * sc, sp.cv.width * sc, sp.cv.height * sc); }); g.restore(); }
  function paintCrowns(g, X, Y, S, V, W2, H2, NOW) { if (!LID || !LID.ok || !LID.grid) return 0; var onP = V === 'photo', more = 0, pad = 20 / S + 16, x0 = MAP.x - W2 / 2 / S - pad, x1 = MAP.x + W2 / 2 / S + pad, y0 = MAP.y - H2 / 2 / S - pad, y1 = MAP.y + H2 / 2 / S + pad;
    var art = V === 'land' && LID.ai, CR = crownRecs(), vis = LID.c.filter(function (c) { return !c.x && c.m[0] > x0 && c.m[0] < x1 && c.m[1] > y0 && c.m[1] < y1; }), gate = LID.gate, intro = MAP.intro, fill = onP ? Math.max(0, Math.min(1, (S - 4) / 3)) : 1;
    if (intro && NOW - intro > 1700) intro = MAP.intro = 0;
    var grow = function (c) { if (!intro) return 1; var t = (NOW - intro - 300 - 700 * Math.hypot(c.m[0] - gate[0], c.m[1] - gate[1]) / LID.span) / 450; if (t < 1) more = 1; t = Math.max(0, Math.min(1, t)); return 1 - Math.pow(1 - t, 3); };
    var shape = function (c, k, ox, oy) { var cx0 = X(c.m) + (ox || 0), cy0 = Y(c.m) + (oy || 0), n = c.rr.length; if (S < 0.8) { var rr = Math.max(1.1, c.rm * S * k); g.moveTo(cx0 + rr, cy0); g.arc(cx0, cy0, rr, 0, 7); return; }
      var pts = c.rr.map(function (r, i) { var a = i / n * Math.PI * 2; return [cx0 + Math.cos(a) * r * S * k, cy0 - Math.sin(a) * r * S * k]; }), md = function (i) { var a = pts[i % n], b = pts[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }, m0 = md(n - 1);
      g.moveTo(m0[0], m0[1]); for (var i = 0; i < n; i++) { var mm = md(i); g.quadraticCurveTo(pts[i][0], pts[i][1], mm[0], mm[1]); } g.closePath(); };
    if (MAP.mode === 'place' && MAP.cid && LID.by[MAP.cid]) { var c0 = LID.by[MAP.cid], px = { id: c0.id, h: c0.h, la: c0.la, lo: c0.lo, m: [MAP.x, MAP.y], rr: c0.rr0.map(function (r) { return r * MAP.ck; }) }; px.rm = px.rr.reduce(function (a, b) { return a + b; }, 0) / px.rr.length; vis = vis.filter(function (c) { return c.id !== MAP.cid; }).concat([px]); }
    var K = vis.map(function (c) { return { c: c, k: grow(c), r: CR[c.id] }; }).filter(function (q) { return q.k > 0.02; });
    /* their shadows to the south-south-east, as the hills are lit */
    if (onP) { if (S >= 1.6) { g.beginPath(); K.forEach(function (q) { if (!(q.r && q.r.l)) shape(q.c, q.k); }); g.strokeStyle = 'rgba(238,241,236,' + Math.min(0.42, (S - 1.6) * 0.3).toFixed(3) + ')'; g.lineWidth = 0.8; g.stroke(); } fill = 0; }
    if (S >= 0.8 && V !== 'plan' && fill > 0 && !art) { g.save(); g.globalCompositeOperation = 'multiply'; g.beginPath(); K.forEach(function (q) { var L = Math.min(14, q.c.h * 0.15 * S) * q.k; shape(q.c, q.k, 0.34 * L, 0.94 * L); }); g.fillStyle = 'rgba(20,33,26,' + (0.22 * fill).toFixed(3) + ')'; g.fill(); g.restore(); }
    /* the crowns not yet named, pale to dark by height, in six bands */
    var lo = onP ? '#8A9C7C' : V === 'plan' ? '#E3E8DC' : '#C9D3BB', hi = onP ? '#3F5A42' : V === 'plan' ? '#C3CDB6' : '#6E8468';
    for (var b = 0; b < 6 && !art && !onP; b++) { g.beginPath(); var any = 0; K.forEach(function (q) { if (q.r && q.r.l) return; var t = Math.max(0, Math.min(0.999, (q.c.h - 5) / 30)); if (Math.floor(t * 6) !== b) return; shape(q.c, q.k); any = 1; }); if (!any) continue;
      if (onP && fill < 1) { g.strokeStyle = 'rgba(238,241,236,' + (0.4 * (1 - fill)).toFixed(3) + ')'; g.lineWidth = 1; g.stroke(); }
      if (fill > 0) { g.globalAlpha = (V === 'plan' ? 1 : 0.92) * fill; g.fillStyle = mix(lo, hi, (b + 0.5) / 6); g.fill(); g.globalAlpha = 1; if (V === 'plan' || S >= 2.5) { g.strokeStyle = V === 'plan' ? 'rgba(20,33,26,.28)' : 'rgba(20,33,26,.16)'; g.lineWidth = 0.75; g.stroke(); } } }
    if (art && !HID.lidar) paintHD(g, X, Y, S, K, W2, H2);
    /* the named crowns in their family's colour, a fine ring; just named, the colour opens out from the top */
    K.forEach(function (q) { if (!q.r || !q.r.l) return; var col = FAM[famOf(q.r.l)], wp = MAP.wipe && MAP.wipe[q.c.id], wt = wp ? Math.min(1, (NOW - wp) / 600) : 1; if (wt < 1) more = 1;
      g.save(); if (wt < 1) { g.beginPath(); g.arc(X(q.c.m), Y(q.c.m), Math.max(2, q.c.rm * 1.6 * S * wt), 0, 7); g.clip(); } g.beginPath(); shape(q.c, q.k); if (art) g.globalAlpha = 0.32; else g.globalAlpha = onP ? 0.22 : V === 'plan' ? 0.6 : 0.95; g.fillStyle = col; g.fill(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.strokeStyle = onP ? '#EEF1EC' : art ? col : 'rgba(20,33,26,.75)'; g.lineWidth = onP ? 1.6 : art ? 2 : 1; g.stroke(); g.restore(); });
    /* close in: light on each crown from the north-west, and its top */
    if (S >= 2.5 && fill > 0 && V !== 'plan' && !art) K.forEach(function (q) { var x = X(q.c.m), y = Y(q.c.m), r = q.c.rm * S * q.k, gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, 0, x - r * 0.35, y - r * 0.35, r * 1.1); gr.addColorStop(0, 'rgba(250,252,245,' + (0.28 * fill).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(250,252,245,0)'); g.beginPath(); shape(q.c, q.k); g.fillStyle = gr; g.fill(); });
    if (S >= 3 && !art && !onP) { g.beginPath(); K.forEach(function (q) { var x = X(q.c.m), y = Y(q.c.m); if (V === 'plan' && q.r && q.r.l) { g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); } else { g.moveTo(x + 1.3, y); g.arc(x, y, 1.3, 0, 7); } }); g.strokeStyle = g.fillStyle = 'rgba(20,33,26,.55)'; g.lineWidth = 1; g.fill(); if (V === 'plan') g.stroke(); }
    /* closer still: each crown's height */
    if (S >= 6 && V === 'plan' && !HID.labels) { g.font = '500 9px Plex, ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'top'; K.forEach(function (q) { if (q.r) return; if (q.c.rm * S < 16) return; halo(g, Math.round(q.c.h) + ' M', X(q.c.m), Y(q.c.m) + 4, onP); }); g.textBaseline = 'alphabetic'; }
    var sc = MAP.csel && LID.by[MAP.csel]; if (sc) { g.beginPath(); shape(sc, 1); g.strokeStyle = onP ? '#EEF1EC' : '#14211A'; g.lineWidth = 2.5; g.stroke(); }
    return more; }
  /* a crown tapped that no one has named: its height, how far, any 1994 mark on it; RECORD makes it a tree met, here */
  function peekC(id) { var c = LID && LID.by[id]; if (!c) return; peek(null); MAP.csel = id; var p = $('#pk'), d = G.at ? Math.round(metres([G.at.lat, G.at.lon], [c.la, c.lo])) : null, am = archOn(c);
    p.classList.remove('all');p.innerHTML = '<button class="pkb" type="button" data-a="cx" aria-label="Back">←</button><i class="none crn"></i><div class="pki"><b>' + Math.round(c.h) + ' M</b><em>' + esc([am ? say('1994') + ' · ' + say('NO.') + ' ' + am.no + (am.w ? ' ' + am.w : '') : '', d != null ? d + ' M ' + say('AWAY') : ''].filter(Boolean).join(' · ')) + '</em><em>' + esc(say('LIDAR') + ' ' + (c.rm * 2).toFixed(0) + ' M') + '</em></div>' +
      '<div class="pka"><button type="button" data-a="cdel">' + esc(say('DELETE')) + '</button><button type="button" data-a="credo">' + esc(say('REDO')) + '</button><button type="button" data-a="cname">' + esc(say('RECORD')) + '</button></div>'; p.hidden = false; shAway(); MAP.dirty = 1; }
  function crownRec(id) { var c = LID && LID.by[id]; if (!c) return; var am = archOn(c); snap(); var r = newRec(''); r.lat = c.la; r.lon = c.lo; r.acc = 1; r.src = 'lidar'; r.cr = c.id; r.gx = 0; r.ch = c.h; if (am) { r.no = String(am.no); r.ar = am.id; } r.ed = Date.now(); saveRec(); MAP.csel = null; $('#pk').hidden = true; showMap(false); openSheet(r.id, 'map'); }

  /* ───────── 1994: the pinetum's own hand-drawn map of that year, its numbered trees read off it and laid on the land by its fence corners
     (each with how far it may be out); shown only when asked for in the key; a mark is made a tree met only by someone there, at the tree ───────── */
  var ARC = null;
  function arch() { if (ARC) return ARC; ARC = { m: [], ok: 0 }; fetch('/pinetum-1994.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (!j || !Array.isArray(j.marks)) return;
      ARC.m = j.marks.map(function (q) { return { id: 'a' + q[0] + '.' + q[1].toFixed(5), no: q[0], la: q[1], lo: q[2], e: q[3], w: q[4] || '', c: q[5] || '', p: Array.isArray(q[6]) ? q[6] : null }; }); ARC.ok = 1; legend(); MAP.dirty = 1; }).catch(function () {}); return ARC; }
  /* where a 1994 mark stands: on the laser's crown it was found as (wherever that crown is now), else moved with its found neighbours */
  var apos = function (a) { var c = a.c && LID && LID.ok && LID.by[a.c]; if (c && !c.x) return [c.la, c.lo]; return a.p || [a.la, a.lo]; };
  var archDone = function (a) { return REC.some(function (r) { return r.ar === a.id; }); };
  function archOn(c) { if (!ARC || !ARC.ok) return null; return ARC.m.filter(function (a) { return a.c === c.id && !archDone(a); })[0] || null; }
  function archAt(x, y, X, Y) { if (!MAP.arch || !ARC || !ARC.ok) return null; frame(); var best = null, bd = 16; ARC.m.forEach(function (a) { if (archDone(a)) return; var ap = apos(a), m = toM(ap[0], ap[1]), d = Math.hypot(X(m) - x, Y(m) - y); if (d < bd) { bd = d; best = a; } }); return best; }
  /* ───────── WAYS: the road, the tracks and the paths. The laser's lines are where they start; anyone can set a line's kind, shape it, add one or
     take one away, and each change is kept in the pinetum's shared record with what it was before ───────── */
  var WAYS = get('da.conifers.ways.v1', []); if (!Array.isArray(WAYS)) WAYS = []; var WL = null, WLK = '', pinT = 0, WKN = ['path', 'track', 'road'], PAST = null;
  var hs = function (t) { var h = 2166136261; for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  var wid = function (g) { var a = g[0], b = g[g.length - 1]; return 'lp' + hs([a[0], a[1], b[0], b[1]].map(function (v) { return (+v).toFixed(5); }).join()); };
  var wayOf = function (id) { return WAYS.filter(function (w) { return w.id === id; })[0]; };
  var thin = function (g, n) { var r6 = function (p) { return [+(+p[0]).toFixed(6), +(+p[1]).toFixed(6)]; }; if (g.length <= n) return g.map(r6); var out = [], st = (g.length - 1) / (n - 1); for (var i = 0; i < n; i++) out.push(r6(g[Math.round(i * st)])); return out; };
  /* the history of a thing: newest first, what each field was before; one hand's edits within ten minutes are one entry */
  var hxU = function (a, b, cap) { var m = {}; (a || []).concat(b || []).forEach(function (e) { if (!e || !e.at) return; var k = e.at + '|' + (e.by || ''), h = m[k]; if (!h || Object.keys(e.f || {}).length > Object.keys(h.f || {}).length) m[k] = e; }); return Object.keys(m).map(function (k) { return m[k]; }).sort(function (x, y) { return y.at - x.at; }).slice(0, cap || 24); };
  function hxAdd(o, prev, cap) { var h = Array.isArray(o.hx) ? o.hx : [], t = Date.now(), top = h[0];
    if (top && top.by === ME && t - top.at < 600000) Object.keys(prev).forEach(function (f) { if (!(f in top.f)) top.f[f] = prev[f]; }); else h.unshift({ at: t, by: ME, f: prev }); o.hx = h.slice(0, cap || 24); }
  function pinSoon() { if (!PIND) { PIND = 1; put('da.conifers.pind.v1', 1); } clearTimeout(pinT); pinT = setTimeout(pinNow, 2500); }
  /* what is here and not yet with everyone: remembered through a closed page, tried again each minute */
  var PIND = get('da.conifers.pind.v1', 1);
  function saveWays() { WL = null; NET = null; if (!PAST) put('da.conifers.ways.v1', WAYS); if (!MERGING && !PAST) pinSoon(); MAP.dirty = 1; }
  /* every way as drawn: the road, then the laser's lines, each as changed here or by anyone, then the ones added */
  function wayL() { if (!LID || !LID.ok) return []; frame(); var k = C0[0] + ',' + C0[1]; if (WL && WLK === k) return WL; WLK = k; var by = {}, out = [];
    (PAST ? PAST.ways || [] : WAYS).forEach(function (o) { if (o && o.id) by[o.id] = o; });
    var one = function (id, k0, g0, src) { var o = by[id]; delete by[id]; var g = o && Array.isArray(o.g) && o.g.length > 1 ? o.g : g0; if (!g || g.length < 2) return; out.push({ id: id, k: o && WKN.indexOf(o.k) >= 0 ? o.k : k0, g: g, s: src, x: o && o.x ? 1 : 0, o: o || null }); };
    if (LID.road) one('rd0', 'road', LID.road, 'osm'); (LID.paths || []).forEach(function (g) { if (g.length > 1) one(wid(g), 'path', g, 'lidar'); });
    Object.keys(by).forEach(function (id) { one(id, 'path', null, 'own'); });
    out.forEach(function (w) { w.m = w.g.map(function (p) { return toM(p[0], p[1]); }); }); WL = out; return out; }
  var simp = function (g, tol) { if (g.length < 3) return g.slice(); var P = g.map(function (p) { return toM(p[0], p[1]); }), k = g.map(function () { return 0; }), st = [[0, g.length - 1]]; k[0] = k[g.length - 1] = 1;
    while (st.length) { var q = st.pop(), a = q[0], b = q[1], bd = 0, bi = -1, vx = P[b][0] - P[a][0], vy = P[b][1] - P[a][1], L2 = vx * vx + vy * vy || 1; for (var i = a + 1; i < b; i++) { var t = Math.max(0, Math.min(1, ((P[i][0] - P[a][0]) * vx + (P[i][1] - P[a][1]) * vy) / L2)), d = Math.hypot(P[a][0] + vx * t - P[i][0], P[a][1] + vy * t - P[i][1]); if (d > bd) { bd = d; bi = i; } } if (bi > 0 && bd > tol) { k[bi] = 1; st.push([a, bi], [bi, b]); } }
    return g.filter(function (p, i) { return k[i]; }); };
  var wayGet = function (id) { return wayL().filter(function (w) { return w.id === id; })[0]; };
  /* drawn by kind: a path a fine cream line, a track wider, the road widest with a darker edge; on the plan in ink; the chosen one ringed */
  function paintPaths(g, X, Y, S, V) { var L = HID.paths || (S < 0.2 && FM.ok) ? [] : wayL(); if (!L.length) return 0; var onP = V === 'photo', pl = V === 'plan', n = 0, cl = function (a, v, b) { return Math.max(a, Math.min(b, v)); };
    var ST = { path: { w: cl(1.1, 1.7 * S, 4.5), cw: 1.8, c: onP ? 'rgba(16,20,16,.55)' : 'rgba(74,60,40,.42)', f: onP ? 'rgba(250,246,236,.92)' : '#FBF8EE' },
      track: { w: cl(2.2, 2.8 * S, 6.5), cw: 2, c: onP ? 'rgba(16,20,16,.6)' : 'rgba(74,60,40,.5)', f: onP ? 'rgba(246,240,226,.95)' : '#F7F2E5' },
      road: { w: cl(3.4, 5 * S, 10), cw: 2.6, c: onP ? 'rgba(16,20,16,.66)' : 'rgba(62,52,40,.6)', f: onP ? 'rgba(232,226,210,.96)' : '#E6DECD' } };
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; var shaping = DR && DR.way ? DR.wid : null;
    if (shaping || MAP.mode === 'draw') L.forEach(function (w) { if (!w.x) return; g.beginPath(); curve(g, w.m, X, Y); g.setLineDash([2, 4]); g.strokeStyle = onP ? 'rgba(246,247,242,.45)' : 'rgba(20,33,26,.3)'; g.lineWidth = 1.2; g.stroke(); g.setLineDash([]); });
    var sel = MAP.wsel && L.filter(function (w) { return w.id === MAP.wsel && !w.x; })[0]; if (sel && sel.id !== shaping) { var s0 = ST[sel.k]; g.beginPath(); curve(g, sel.m, X, Y); g.strokeStyle = onP ? 'rgba(246,247,242,.92)' : 'rgba(20,33,26,.82)'; g.lineWidth = s0.w + s0.cw + 5; g.stroke(); }
    WKN.forEach(function (k) { var s1 = ST[k], L2 = L.filter(function (w) { return w.k === k && !w.x && w.id !== shaping; }); if (!L2.length) return; n += L2.length; var tr = function () { g.beginPath(); L2.forEach(function (w) { curve(g, w.m, X, Y); }); };
      if (pl) { tr(); if (k === 'path') { g.setLineDash([5, 3]); g.strokeStyle = 'rgba(20,33,26,.55)'; g.lineWidth = Math.max(1, s1.w * 0.55); g.stroke(); g.setLineDash([]); } else if (k === 'track') { g.strokeStyle = 'rgba(20,33,26,.66)'; g.lineWidth = s1.w * 0.6 + 1.6; g.stroke(); g.strokeStyle = '#F3F4EE'; g.lineWidth = s1.w * 0.6; g.stroke(); } else { g.strokeStyle = 'rgba(20,33,26,.72)'; g.lineWidth = s1.w + 2; g.stroke(); g.strokeStyle = '#F3F4EE'; g.lineWidth = s1.w; g.stroke(); } return; }
      tr(); g.strokeStyle = s1.c; g.lineWidth = s1.w + s1.cw; g.stroke(); g.strokeStyle = s1.f; g.lineWidth = s1.w; g.stroke(); });
    g.restore(); return n; }
  /* the way nearest a tap, within a finger of its line */
  function wayAt(x, y, X, Y) { if (HID.paths) return null; var best = null, bd = 11; wayL().forEach(function (w) { if (w.x) return; var m = w.m; for (var i = 1; i < m.length; i++) { var ax = X(m[i - 1]), ay = Y(m[i - 1]), vx = X(m[i]) - ax, vy = Y(m[i]) - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / ((vx * vx + vy * vy) || 1))), d = Math.hypot(ax + vx * t - x, ay + vy * t - y); if (d < bd) { bd = d; best = w; } } }); return best; }
  /* one way, tapped: its kind (PATH, TRACK, ROAD: one tap sets it), how long, where it came from; SHAPE to move its points, DELETE */
  function peekW(id) { var w = wayGet(id), p = $('#pk'); if (!w || w.x) { peek(null); return; } peek(null); MAP.wsel = id; var o = w.o, ro = !!PAST;
    p.classList.remove('all');p.innerHTML = '<button class="pkb" type="button" data-a="x" aria-label="Back">←</button><i class="none wy wy-' + w.k + '"></i>' +
      '<div class="pki"><b>' + esc(say(w.k.toUpperCase())) + '</b><em>' + esc([Math.round(lenOf(w.g)) + ' M', w.s === 'lidar' ? say('LIDAR') : w.s === 'osm' ? say('OSM') : '', o && o.ed ? day(o.ed) : ''].filter(Boolean).join(' · ')) + '</em></div>' +
      '<div class="pka">' + (ro ? '' : '<button type="button" class="mo" data-a="more">' + esc(say('MORE')) + '</button><span class="seg ex" role="group">' + WKN.map(function (k) { return '<button type="button" data-a="wk" data-k="' + k + '" aria-pressed="' + (w.k === k) + '">' + esc(say(k.toUpperCase())) + '</button>'; }).join('') + '</span><button type="button" class="ex" data-a="wdel">' + esc(say('DELETE')) + '</button><button type="button" class="ex" data-a="wshape">' + esc(say('SHAPE')) + '</button>') + '</div>';
    p.hidden = false; shAway(); MAP.dirty = 1; }
  /* a change to one way: the laser's line copied the first time, the field's old value kept in its history */
  function wayEdit(id, ch) { var w = wayGet(id); if (!w) return; var o = wayOf(id), prev = {};
    if (!o) { o = { id: id, k: w.k, g: thin(w.g, 400), at: Date.now() }; WAYS.push(o); }
    Object.keys(ch).forEach(function (f) { var cur = f === 'g' ? o.g || w.g : f === 'x' ? o.x ? 1 : 0 : o[f]; if (JSON.stringify(cur) === JSON.stringify(ch[f])) return; prev[f] = f === 'g' ? thin(cur, 40) : cur == null ? '' : cur; o[f] = ch[f]; });
    if (!o.x) delete o.x; if (!Object.keys(prev).length) return; hxAdd(o, prev, 12); o.ed = Date.now(); o.by = ME; saveWays(); }
  function wayDraw(id) { var w = id && wayGet(id); menu(false); peek(null); DR = { k: w ? w.k : 'path', way: 1, wid: w ? w.id : null, id: null, g: w ? simp(w.g, 1.5).map(function (p) { return [+p[0], +p[1]]; }) : [], pi: [], gps: false }; DR.g0 = JSON.stringify(DR.g); DR.pi = DR.g.map(function () { return ''; });
    MAP.mode = 'draw'; frame(); $('#pl').hidden = false; D.body.classList.add('drawing'); $('#dwx').dataset.sure = ''; $('#dwx').textContent = '←'; $('#dwr2').dataset.sure = ''; drawInfo(); vib(6); MAP.dirty = 1; }
  function wayDone() { var d = DR; drawEnd(); if (d.g.length < 2 || (d.wid && JSON.stringify(d.g) === d.g0)) { if (d.wid) peekW(d.wid); return; } snap(); var g = thin(d.g, 400);
    if (d.wid) wayEdit(d.wid, { g: g }); else { var o = { id: 'w' + uid(), k: d.k, g: g, at: Date.now(), ed: Date.now(), by: ME }; WAYS.push(o); saveWays(); d.wid = o.id; } peekW(d.wid); vib(8); }
  /* what came from the shared record: the later edit of each way wins, the histories of both kept */
  var CX = get('da.conifers.cx.v1', []); if (!Array.isArray(CX)) CX = [];
  var cxOf = function (id) { return CX.filter(function (o) { return o.id === id; })[0]; };
  function saveCx() { LIDK = ''; if (!PAST) put('da.conifers.cx.v1', CX); if (!MERGING && !PAST) pinSoon(); MAP.dirty = 1; }
  function cxEdit(id, ch) { if (!LID || !LID.by[id]) return; var o = cxOf(id), prev = {}; if (!o) { o = { id: id, at: Date.now() }; CX.push(o); }
    Object.keys(ch).forEach(function (f) { var cur = o[f] == null ? '' : o[f]; if (cur === ch[f]) return; prev[f] = cur; if (ch[f] === '' || ch[f] == null) delete o[f]; else o[f] = ch[f]; });
    if (!Object.keys(prev).length) return; hxAdd(o, prev, 12); o.ed = Date.now(); o.by = ME; saveCx(); }
  function cxMerge(L) { var ch = 0; (L || []).forEach(function (o) { if (!o || typeof o.id !== 'string') return; var m = cxOf(o.id); if (!m || (o.ed || 0) > (m.ed || 0)) FRM[o.id] = o.ed; if (!m) { CX.push(o); ch = 1; return; } var h = hxU(m.hx, o.hx, 12); if ((o.ed || 0) > (m.ed || 0)) { o.hx = h; CX[CX.indexOf(m)] = o; ch = 1; } else if (h.length !== (m.hx || []).length) { m.hx = h; ch = 1; } }); if (ch) saveCx(); }
  /* REDO: the crown moved under the cross, − and + make it smaller or larger, SET keeps it */
  function crownRedo(id) { var c = LID && LID.by[id]; if (!c) return; peek(null); MAP.mode = 'place'; MAP.cid = id; MAP.ck = c.rr0 && c.rr0[0] ? c.rr[0] / c.rr0[0] : 1; frame(); MAP.x = c.m[0]; MAP.y = c.m[1]; MAP.s = Math.max(MAP.s, 2.2); $('#pl').hidden = false; D.body.classList.add('placing'); D.body.classList.add('credo'); $('#plh').textContent = say('REDO'); placeInfo(); vib(6); MAP.dirty = 1; }
  $('#plk0').addEventListener('click', function () { MAP.ck = Math.max(0.3, (MAP.ck || 1) / 1.1); vib(3); MAP.dirty = 1; }); $('#plk1').addEventListener('click', function () { MAP.ck = Math.min(3, (MAP.ck || 1) * 1.1); vib(3); MAP.dirty = 1; });
  function wayMerge(L) { var ch = 0; (L || []).forEach(function (o) { if (!o || typeof o.id !== 'string' || !Array.isArray(o.g)) return; var m = wayOf(o.id); if (!m || (o.ed || 0) > (m.ed || 0)) FRM[o.id] = o.ed; if (!m) { WAYS.push(o); ch = 1; return; } var h = hxU(m.hx, o.hx, 12);
      if ((o.ed || 0) > (m.ed || 0)) { o.hx = h; WAYS[WAYS.indexOf(m)] = o; ch = 1; } else if (h.length !== (m.hx || []).length) { m.hx = h; ch = 1; } }); if (ch) saveWays(); }
  function paintArch(g, X, Y, S, onP) { if (!MAP.arch || !ARC || !ARC.ok) return; var ink = onP ? '#F3EBDB' : '#6B5537', box = [], nums = S >= 1.4;
    g.font = '500 9.5px Plex, ui-monospace, monospace'; g.textAlign = 'left'; g.textBaseline = 'middle';
    ARC.m.forEach(function (a) { if (archDone(a)) return; var ap = apos(a), m = toM(ap[0], ap[1]), x = X(m), y = Y(m), sel = MAP.asel === a.id, fd = !!(a.c && LID && LID.by[a.c]);
      if (sel && a.e * S > 6) { g.beginPath(); g.arc(x, y, a.e * S, 0, 7); g.setLineDash([2, 3]); g.strokeStyle = onP ? 'rgba(243,235,219,.7)' : 'rgba(107,85,55,.55)'; g.lineWidth = 1; g.stroke(); g.setLineDash([]); }
      var rd = sel ? 4 : S < 0.9 ? 1.8 : S < 3 ? 2.6 : 3.4; g.beginPath(); g.arc(x, y, rd, 0, 7); if (fd) { g.fillStyle = ink; g.fill(); if (onP || sel || S >= 3) { g.strokeStyle = onP ? 'rgba(16,20,16,.7)' : '#FBF8EE'; g.lineWidth = 1.2; g.stroke(); } } else { g.fillStyle = onP ? 'rgba(16,20,16,.35)' : 'rgba(251,248,238,.6)'; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.3; g.stroke(); }
      if (!nums && !sel) return; var tx = String(a.no), tw = g.measureText(tx).width + 4, bx = x + 4, by = y - 6;
      if (!sel && box.some(function (b) { return bx < b[0] + b[2] && bx + tw > b[0] && by < b[1] + 12 && by + 12 > b[1]; })) return; box.push([bx, by, tw]); halo(g, tx, bx + 1, y, onP, ink); }); g.textBaseline = 'alphabetic'; }
  function peekA(a) { peek(null); MAP.asel = a.id; var p = $('#pk'), d = G.at ? Math.round(metres([G.at.lat, G.at.lon], apos(a))) : null, c = LID && LID.by[a.c];
    p.classList.remove('all');p.innerHTML = '<button class="pkb" type="button" data-a="cx" aria-label="Back">←</button><i class="none arc">' + esc(String(a.no)) + '</i><div class="pki"><b>' + esc(say('NO.') + ' ' + a.no + (a.w ? ' ' + a.w : '')) + '</b><em>' + esc([say('1994'), '± ' + Math.round(a.e) + ' M', c ? Math.round(c.h) + ' M' : ''].filter(Boolean).join(' · ')) + '</em><em>' + esc(d != null ? d + ' M ' + say('AWAY') : '') + '</em></div>' +
      '<div class="pka"><button type="button" data-a="aname">' + esc(say('RECORD')) + '</button></div>'; p.hidden = false; shAway(); MAP.dirty = 1; }
  function archRec(id) { var a = ARC && ARC.m.filter(function (x) { return x.id === id; })[0]; if (!a) return; var c = LID && LID.by[a.c]; snap(); var r = newRec(''); r.no = String(a.no); r.ar = a.id; r.gx = 0;
    if (c) { r.lat = c.la; r.lon = c.lo; r.acc = 1; r.src = 'lidar'; r.cr = c.id; r.ch = c.h; } else { var ap = apos(a); r.lat = ap[0]; r.lon = ap[1]; r.acc = a.e; r.src = 'map'; } r.ed = Date.now(); saveRec(); MAP.asel = null; $('#pk').hidden = true; showMap(false); openSheet(r.id, 'map'); }
  /* a photograph's thumbnail as something the map can draw */
  var THI = {}; function thumb(id) { if (!FT[id]) return null; var im = THI[id]; if (!im) { im = THI[id] = new Image(); im.onload = function () { MAP.dirty = 1; }; im.src = FT[id]; } return im.complete && im.naturalWidth ? im : null; }
  /* the pinetum's edge: its own outline where the map has one, else around its trees, else the block north of Renfrew Road */
  function edgeOf() { frame(); if (LID && LID.em) return LID.em; var o = (MAP.ground || []).filter(function (e) { return /pinetum/i.test(e.t && e.t.name || '') && e.g.length > 2; })[0]; if (o) return o.g.map(function (p) { return toM(p[0], p[1]); });
    var s0 = site(), hs = here().filter(function (r) { return metres(s0, [r.lat, r.lon]) < 800; }).map(function (r) { return toM(r.lat, r.lon); }), H = hs.length > 2 ? hull(hs) : null;
    if (H && H.length > 2 && haOf(H) > 2) { var cx0 = 0, cy0 = 0; H.forEach(function (p) { cx0 += p[0]; cy0 += p[1]; }); cx0 /= H.length; cy0 /= H.length; return H.map(function (p) { var dx = p[0] - cx0, dy = p[1] - cy0, d = Math.hypot(dx, dy) || 1; return [p[0] + dx / d * 60, p[1] + dy / d * 60]; }); }
    var c = toM(s0[0], s0[1]), e = []; for (var i = 0; i < 48; i++) { var a = i / 48 * Math.PI * 2; e.push([c[0] + Math.cos(a) * 320, c[1] + Math.sin(a) * 225]); } return e; }
  /* a line through its points, rounded at each bend as a path is walked */
  function curve(cx, ms, X, Y) { var n = ms.length; cx.moveTo(X(ms[0]), Y(ms[0])); if (n < 3) { if (n === 2) cx.lineTo(X(ms[1]), Y(ms[1])); return; }
    for (var i = 1; i < n - 1; i++) { var a = ms[i], b = ms[i + 1]; cx.quadraticCurveTo(X(a), Y(a), (X(a) + X(b)) / 2, (Y(a) + Y(b)) / 2); } cx.lineTo(X(ms[n - 1]), Y(ms[n - 1])); }
  /* the paths on the ground (the map's tracks and those drawn here) as a network; a walk goes along them where that is not far out of its way */
  var NET = null, NETK = '';
  function net() { var k = (MAP.ground ? MAP.ground.length : 0) + '|' + (LID && LID.paths ? LID.paths.length : 0) + '|' + FEAT.filter(function (f) { return f.k === 'track'; }).map(function (f) { return f.id + f.ed; }).join(); if (NET && NETK === k) return NET; frame();
    var P = [], A = [], at = {}, node = function (m) { var h = Math.round(m[0] / 3) + ',' + Math.round(m[1] / 3); if (at[h] == null) { at[h] = P.length; P.push(m); A.push([]); } return at[h]; }, ends = [];
    var add = function (g) { var prev = null; g.forEach(function (p, i) { var j = node(toM(p[0], p[1])); if (prev != null && prev !== j) { var d = Math.hypot(P[j][0] - P[prev][0], P[j][1] - P[prev][1]); A[j].push([prev, d]); A[prev].push([j, d]); } if (i === 0 || i === g.length - 1) ends.push(j); prev = j; }); };
    (MAP.ground || []).forEach(function (e) { if (e.t && /^(track|path|footway|bridleway|service|unclassified|residential)$/.test(e.t.highway || '') && e.g.length > 1) add(e.g); });
    FEAT.forEach(function (f) { if (f.k === 'track' && f.g && f.g.length > 1) add(f.g); }); wayL().forEach(function (w) { if (!w.x) add(w.g); });
    ends.forEach(function (j) { var bd = 15, bi = -1; P.forEach(function (q, i) { if (i === j) return; var d = Math.hypot(q[0] - P[j][0], q[1] - P[j][1]); if (d < bd && !A[j].some(function (x) { return x[0] === i; })) { bd = d; bi = i; } }); if (bi >= 0) { A[j].push([bi, bd]); A[bi].push([j, bd]); } });
    NET = { p: P, a: A }; NETK = k; return NET; }
  function legOf(a, b) { var N = net(), P = N.p; if (P.length < 2) return [a, b]; var near = function (m) { var bd = 1e9, bi = -1; P.forEach(function (q, i) { var d = Math.hypot(q[0] - m[0], q[1] - m[1]); if (d < bd) { bd = d; bi = i; } }); return [bi, bd]; };
    var s0 = near(a), s1 = near(b), str = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s0[1] > 60 || s1[1] > 60 || s0[0] === s1[0]) return [a, b];
    var D2 = {}, from = {}, done = {}, hp = [[0, s0[0]]]; D2[s0[0]] = 0;
    while (hp.length) { var bi = 0; for (var i = 1; i < hp.length; i++) if (hp[i][0] < hp[bi][0]) bi = i; var cur = hp.splice(bi, 1)[0], u = cur[1]; if (done[u]) continue; done[u] = 1; if (u === s1[0]) break; if (cur[0] > str * 2.5 + 200) break;
      N.a[u].forEach(function (e) { var nd = cur[0] + e[1]; if (D2[e[0]] == null || nd < D2[e[0]]) { D2[e[0]] = nd; from[e[0]] = u; hp.push([nd, e[0]]); } }); }
    if (D2[s1[0]] == null || D2[s1[0]] + s0[1] + s1[1] > str * 2 + 40) return [a, b];
    var path = [], v = s1[0]; while (v != null && v !== s0[0]) { path.unshift(P[v]); v = from[v]; } path.unshift(P[s0[0]]); return [a].concat(path, [b]); }
  function walkLine(f) { var k = f.ed + '|' + NETK + '|' + f.g.length; if (f._wl && f._wk === k) return f._wl; net(); k = f.ed + '|' + NETK + '|' + f.g.length; var ms = f.g.map(function (p) { return toM(p[0], p[1]); }), out = [ms[0]];
    for (var i = 1; i < ms.length; i++) out = out.concat(legOf(ms[i - 1], ms[i]).slice(1)); Object.defineProperty(f, '_wl', { value: out, writable: true, configurable: true, enumerable: false }); Object.defineProperty(f, '_wk', { value: k, writable: true, configurable: true, enumerable: false }); return out; }
  var shortName = function (l) { if (!l) return ''; return l.split(' ').map(function (w, i) { return i ? w.slice(0, 5) : w[0] + '.'; }).join(' '); };

  /* on the way in: the pinetum's name and its planter's, for a moment */
  var ttlT = 0; function title() { var t = $('#ttl'); if (!t) return; t.innerHTML = '<b>' + esc(say('RAWHITI J. D. (IAN) McKEAN PINETUM')) + '</b>'; t.hidden = false; t.classList.remove('go'); void t.offsetWidth; t.classList.add('go'); clearTimeout(ttlT); ttlT = setTimeout(function () { t.hidden = true; }, 3400); }
  function showMap(on) { if (!on && PAST) timeGo('NOW'); if (!on && HL) setTimeout(heroSoon, 0); $('#mp').hidden = !on; $('#main').classList.toggle('off', on); D.body.classList.toggle('onmap', on); $('#mapb').setAttribute('aria-pressed', String(on)); $('#lstb').setAttribute('aria-pressed', String(!on));
    if (on) { if (!$('#lg').hidden) sheet(false); MAP.barB = Math.round($('.back').getBoundingClientRect().bottom) || 44; $('#mp').style.setProperty('--bar', MAP.barB + 'px'); $('#lgq').appendChild($('#q')); } else { $('.bar').insertBefore($('#q'), $('.bar').firstChild); sheet(false); }
    if (on && !MAP.gon) { gps(true); MAP.gon = 1; size(); osm(); terrain(); legend(); boardLoad(); lidar(); arch(); if (!MAP.fit) { MAP.fit = 1; fitAll(true); } } if (!on) { if (MAP.gon) { MAP.gon = 0; gps(false); } peek(null); menu(false); if (MAP.mode === 'draw') drawEnd(); else if (MAP.mode === 'ref') boardEnd(false); else if (MAP.mode) placeEnd(); } MAP.dirty = 1; }
  /* the map opened the first time: fitted to the trees met (and 40 m about them), else 700 m about the pinetum */
  function fitAll(how) { frame(); lidM(); var vw = cv.clientWidth || 360, vh = cv.clientHeight || 640, tp = (MAP.barB || 44) + 10, dk = $('#dock').getBoundingClientRect(), ft = dk.top > 0 ? vh - dk.top + 10 : 74;
    if (LID && LID.em) { var ex = LID.em.map(function (m) { return m[0]; }), ey = LID.em.map(function (m) { return m[1]; }), bx0 = Math.min.apply(0, ex), bx1 = Math.max.apply(0, ex), by0 = Math.min.apply(0, ey), by1 = Math.max.apply(0, ey);
      var sc = Math.max(0.15, Math.min(6, Math.min((vw - 24) / (bx1 - bx0), (vh - tp - ft - 24) / (by1 - by0)))), fx = (bx0 + bx1) / 2, fy = (by0 + by1) / 2 - (tp - ft) / 2 / sc; MAP.wantFit = 0;
      if (how === true) { MAP.x = fx; MAP.y = fy + 260 / sc; MAP.s = sc / 6; fly(fx, fy, sc, 1200); MAP.intro = Date.now(); title(); } else if (how) fly(fx, fy, sc, 450); else { MAP.x = fx; MAP.y = fy; MAP.s = sc; MAP.dirty = 1; } return; }
    if (how === true) MAP.wantFit = 1;
    var s0 = site(), ms = here().filter(function (r) { return r.l && metres(s0, [r.lat, r.lon]) < 800; }).map(function (r) { return toM(r.lat, r.lon); }), w = cv.clientWidth || 360, h = (cv.clientHeight || 640) - 200;
    if (!ms.length) { var c = toM(site()[0], site()[1]); MAP.x = c[0]; MAP.y = c[1]; MAP.s = Math.min(w, h) / 700; MAP.dirty = 1; return; } var xs = ms.map(function (m) { return m[0]; }), ys = ms.map(function (m) { return m[1]; }), x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
    MAP.x = (x0 + x1) / 2; MAP.y = (y0 + y1) / 2; MAP.s = Math.max(0.2, Math.min(6, Math.min(w / (x1 - x0 + 80), h / (y1 - y0 + 80)))); MAP.dirty = 1; }
  /* ───────── THE FARM about it: the same land, drawn the same way from the same laser, with its fences, tracks and edge. It comes in after the
     pinetum, and only here while it is looked at; FARM opens the farm's own page (/farm), over the same place ───────── */
  var FM = { ok: 0, a: 0 }, FT2 = {}, FTN = [];
  function farmLoad() { if (FM.on || GD) return; FM.on = 1; fetch('/farm-map.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (!j || !j.tiles) return;
      var dc = function (p) { var x = p[0], y = p[1], o = [[x / 10, y / 10]]; for (var i = 2; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; o.push([x / 10, y / 10]); } return o; }; FM.j = j; FM.edge = dc(j.edge); FM.pads = j.pads.filter(function (p) { return p.u !== 'pinetum'; }).map(function (p) { return dc(p.p); }); FM.fence = j.fence.map(dc); FM.track = j.track.map(dc); FM.roads = j.road.map(dc); FM.roof = j.roof.map(dc);
      FM.t = Date.now(); FM.ok = 1; $('#fm').hidden = false; MAP.dirty = 1; }).catch(function () { FM.on = 0; }); }
  /* where the farm lies in this map's own metres: a plain stretch, since both are straight grids of latitude and longitude */
  function farmBox() { var j = FM.j, b = j.box, a = toM(b[0], b[1]), z = toM(b[0] - b[3] / j.k[1], b[1] + b[2] / j.k[0]); return [a[0], a[1], z[0] - a[0], z[1] - a[1], (z[0] - a[0]) / b[2], (z[1] - a[1]) / b[3]]; }
  function farmTile(z, x, y) { var k = z + '-' + x + '-' + y, t = FT2[k], b = FM.j.tiles[z]; if (t) return t.ok ? t : null; if (x < b[0] || y < b[1] || x > b[2] || y > b[3] || FM.j.has[z][y - b[1]].charAt(x - b[0]) !== '1') return null; t = FT2[k] = {}; fetch('/farm-t/' + k + '.webp').then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) { return createImageBitmap(b); }).then(function (im) { im.ok = 1; FT2[k] = im; if (!FTQ) FTQ = setTimeout(function () { FTQ = 0; MAP.dirty = 1; }, 90); }).catch(function () { setTimeout(function () { delete FT2[k]; }, 8000); }); FTN.push(k); if (FTN.length > 90) { var o = FTN.shift(), q = FT2[o]; delete FT2[o]; if (q && q.close) q.close(); } return null; } var FTQ = 0;
  function farmLand(g, X, Y, S, W, H, d, now) { if (!FM.ok) return 0; var B = farmBox(), need = S * d, z = 0, q, r = function (v) { return Math.round(v * d) / d; }, more = 0; while (z < 4 && need > 0.25 * Math.pow(2, z) * 1.15) z++; q = 512 / (0.25 * Math.pow(2, z)); var T = FM.j.tiles[z], ox = X([B[0], 0]), oy = Y([0, B[1]]), sx = S * B[4], sy = S * B[5], n = 0, miss = 0; g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.globalAlpha = FM.a;
    var w = FM.j.wide || [0, 0, FM.j.box[2], FM.j.box[3]];
    for (var y = Math.max(Math.floor(w[1] / q), Math.floor(-oy / sy / q)); y <= Math.min(Math.floor(w[3] / q), Math.floor((H - oy) / sy / q)); y++) for (var x = Math.max(Math.floor(w[0] / q), Math.floor(-ox / sx / q)); x <= Math.min(Math.floor(w[2] / q), Math.floor((W - ox) / sx / q)); x++) { var x0 = r(x * q * sx + ox), y0 = r(y * q * sy + oy), x1 = r((x + 1) * q * sx + ox), y1 = r((y + 1) * q * sy + oy), im = farmTile(z, x, y); if (im) { g.drawImage(im, x0, y0, x1 - x0, y1 - y0); n++; continue; } if (x >= T[0] && y >= T[1] && x <= T[2] && y <= T[3]) miss++;
      for (var u = 1; u <= z; u++) { var p = farmTile(z - u, x >> u, y >> u); if (p) { var f = 512 >> u; g.drawImage(p, (x - (x >> u << u)) * f, (y - (y >> u << u)) * f, f, f, x0, y0, x1 - x0, y1 - y0); n++; break; } } }
    g.restore(); if (FM.a < 1 && n && n >= miss) { if (!FM.t1) FM.t1 = now; FM.a = Math.min(1, (now - FM.t1) / 500); more = 1; } cv.dataset.farm = n; return more; }
  function farmClip(g, X, Y) { var E = edgeOf(); if (!E) return; g.beginPath(); E.forEach(function (p, i) { g[i ? 'lineTo' : 'moveTo'](X(p), Y(p)); }); g.closePath(); g.clip(); }
  function farmLines(g, X, Y, S, V, now) { if (!FM.ok) return 0; if (V !== 'land' && FM.a < 1) { if (!FM.t1) FM.t1 = now; FM.a = Math.min(1, (now - FM.t1) / 500); } var B = farmBox(), P = V === 'photo', pt = function (p) { return [B[0] + p[0] * B[4], B[1] + p[1] * B[5]]; }, ln = function (L, shut) { L.forEach(function (p, i) { var m = pt(p); g[i ? 'lineTo' : 'moveTo'](X(m), Y(m)); }); if (shut) g.closePath(); };
    g.save(); g.globalAlpha = FM.a; g.lineJoin = g.lineCap = 'round'; if (!HID.paths) [[FM.track, 2.6, 0.9, 'rgba(243,235,214,1)'], [FM.roads, 5.5, 1.8, '#FBF8EE']].forEach(function (q) { g.beginPath(); q[0].forEach(function (L) { ln(L); }); var w = Math.max(q[2], q[1] * S); if (P) { g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.2; g.stroke(); return; } g.strokeStyle = 'rgba(74,60,40,.4)'; g.lineWidth = w + 1.5; g.stroke(); g.strokeStyle = q[3]; g.lineWidth = w; g.stroke(); });
    if (!HID.areas) { var w = Math.max(0.55, Math.min(1.7, 0.5 + S * 0.55)), fc = P ? 'rgba(255,255,255,.75)' : 'rgba(20,33,26,.66)'; g.beginPath(); FM.fence.forEach(function (L) { ln(L); }); g.strokeStyle = P ? 'rgba(20,33,26,.35)' : 'rgba(246,247,242,.6)'; g.lineWidth = w + 1.8; g.stroke(); g.strokeStyle = fc; g.lineWidth = w; g.stroke(); posts(g, S, fc); if (S > 0.3 && !P) { g.beginPath(); FM.roof.forEach(function (L) { ln(L, 1); }); g.fillStyle = '#F6F7F2'; g.fill(); g.strokeStyle = 'rgba(20,33,26,.8)'; g.lineWidth = 0.9; g.stroke(); }
      g.beginPath(); ln(FM.edge, 1); g.strokeStyle = P ? 'rgba(20,33,26,.5)' : 'rgba(246,247,242,.8)'; g.lineWidth = 3.6; g.stroke(); g.strokeStyle = P ? 'rgba(238,241,236,.95)' : 'rgba(20,33,26,.78)'; g.lineWidth = 1.3; g.stroke(); }
    g.restore(); return FM.a < 1; }
  /* a fence close to: its posts, one each 4 m, along the line just drawn */
  function posts(g, S, c) { if (S < 2.6) return; g.save(); g.globalAlpha *= Math.min(1, (S - 2.6) / 1.2); g.lineCap = 'round'; g.setLineDash([0.01, 4 * S]); g.strokeStyle = c; g.lineWidth = Math.min(6.5, 2.4 + S * 0.55); g.stroke(); g.restore(); }
  /* the gates in the fences: a pale bar across the line, as long as a gate once near enough for that */
  function farmGates(g, X, Y, S, V, W2, H2) { if (!FM.ok || HID.areas || S < 0.55) return; var B = farmBox(), n = 0; g.save(); g.globalAlpha = FM.a * Math.min(1, (S - 0.55) / 0.35); FM.j.gate.forEach(function (q) { var x = X([B[0] + q[0] / 10 * B[4], 0]), y = Y([0, B[1] + q[1] / 10 * B[5]]); if (x < -30 || y < -30 || x > W2 + 30 || y > H2 + 30) return; n++; var L = Math.max(9, Math.min(60, 4.6 * S)), h = Math.max(4.6, Math.min(7.5, 3.6 + S * 0.35)); g.save(); g.translate(x, y); g.rotate(q[2] * Math.PI / 180); g.beginPath(); g.rect(-L / 2, -h / 2, L, h); g.fillStyle = '#F6F7F2'; g.fill(); g.strokeStyle = '#14211A'; g.lineWidth = 1.5; g.stroke(); g.restore(); }); g.restore(); cv.dataset.gates = n; }
  /* a line of the open map outside the pinetum (worked out once each) */
  function farmHas(e) { if (e.out != null) return e.out; if (!LID || !LID.edge) return false; var E = LID.edge, p = e.g[e.g.length >> 1], c = false; for (var i = 0, j = E.length - 1; i < E.length; j = i++) if ((E[i][0] > p[0]) !== (E[j][0] > p[0]) && p[1] < (E[j][1] - E[i][1]) * (p[0] - E[i][0]) / (E[j][0] - E[i][0]) + E[i][1]) c = !c; return (e.out = !c); }
  function fitFarm() { frame(); var B = farmBox(), xs = FM.edge.map(function (p) { return B[0] + p[0] * B[4]; }), ys = FM.edge.map(function (p) { return B[1] + p[1] * B[5]; }), x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys), vw = cv.clientWidth || 360, vh = cv.clientHeight || 640, tp = (MAP.barB || 44) + 10, dk = $('#dock').getBoundingClientRect(), ft = dk.top > 0 ? vh - dk.top + 10 : 74, sc = Math.min((vw - 24) / (x1 - x0), (vh - tp - ft - 24) / (y1 - y0)); fly((x0 + x1) / 2, (y0 + y1) / 2 - (tp - ft) / 2 / sc, sc, 700); }
  $('#fm').addEventListener('click', function (e) { e.preventDefault(); vib(6); var c = toLL(MAP.x, MAP.y); location.href = '/farm?at=' + c[0].toFixed(5) + ',' + c[1].toFixed(5) + ',' + MAP.s.toFixed(3); });
  /* a kind shown on the map from the list: its trees lit, the rest dim, the map fitted to them */
  function mapFor(l) { var rs = recsFor(l).filter(function (r) { return r.lat != null; }); MAP.focus = l; showMap(true); frame();
    if (rs.length) { var ms = rs.map(function (r) { return toM(r.lat, r.lon); }), xs = ms.map(function (m) { return m[0]; }), ys = ms.map(function (m) { return m[1]; }); MAP.x = (Math.min.apply(0, xs) + Math.max.apply(0, xs)) / 2; MAP.y = (Math.min.apply(0, ys) + Math.max.apply(0, ys)) / 2;
      var span = Math.max(60, Math.max.apply(0, xs) - Math.min.apply(0, xs), Math.max.apply(0, ys) - Math.min.apply(0, ys)); MAP.s = Math.min(cv.clientWidth || 360, cv.clientHeight || 600) / (span * 1.6); if (rs.length === 1) peek(rs[0].id); }
    $('#fo').hidden = false; $('#fo').textContent = '× ' + (info(l)[1] || l); MAP.dirty = 1; }
  $('#fo').addEventListener('click', function () { MAP.focus = null; this.hidden = true; MAP.dirty = 1; });
  var vt = function (f) { if (D.startViewTransition && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) D.startViewTransition(f); else f(); };
  $('#mapb').addEventListener('click', function () { if ($('#mp').hidden) { vib(6); vt(function () { showMap(true); }); } });
  $('#lstb').addEventListener('click', function () { if (!$('#mp').hidden) { vib(6); if (MAP.mode === 'draw' || MAP.mode === 'ref' || MAP.mode) { $('.back').click(); return; } sheet(false); vt(function () { showMap(false); }); } else window.scrollTo({ top: 0, behavior: 'smooth' }); });
  /* the page's ← steps back out of the map (and out of placing) before it leaves the list */
  $('.back').addEventListener('click', function (e) { if (MAP.mode === 'draw') { e.preventDefault(); $('#dwx').click(); return; } if (MAP.mode === 'ref') { e.preventDefault(); boardEnd(false); return; } if (!$('#lg').hidden) { e.preventDefault(); sheet(false); return; } if (MAP.mode) { e.preventDefault(); placeCancel(); return; } if ($('#mp').hidden && !GD) { e.preventDefault(); vt(function () { showMap(true); }); } });
  var viewB = function () { $('#mp').dataset.view = MAP.view; };
  /* the ring: to where you stand (when you are there), to the pinetum, to the whole farm, and round again. Moved since: it starts over */
  var ZR = null; $('#me').addEventListener('click', function () { vib(5); var on = G.at && atSite(G.at.lat, G.at.lon) && metres(site(), [G.at.lat, G.at.lon]) <= 800, z = ZR && Math.hypot(ZR.x - MAP.x, ZR.y - MAP.y) * MAP.s < 60 && Math.abs(Math.log(ZR.s / MAP.s)) < 0.2 ? ZR.k : !ZR && !MAP.touched ? 'pin' : '', k = z === 'pin' && FM.ok ? 'farm' : z === 'me' ? 'pin' : on ? 'me' : 'pin';
    if (k === 'farm') fitFarm(); else if (k === 'me') { frame(); var m = toM(G.at.lat, G.at.lon); fly(m[0], m[1], Math.max(MAP.s, 1.6), 450); } else fitAll('fly'); var a = MAP.anim; ZR = a ? { k: k, x: a.x1, y: a.y1, s: a.s1 } : null; this.dataset.z = k; });
  window.addEventListener('resize', function () { if (!$('#mp').hidden) size(); });
  /* the families, as a key that also hides or shows each */
  /* ───────── THE PINETUM'S OWN LISTS (blocks or sections, species, numbered trees), as the approval page brought them in; kept for offline ───────── */
  var COMP = get('da.conifers.comp.v1', null), BLK = null; if (!COMP || !Array.isArray(COMP.items)) COMP = null;
  function compLoad() { if (navigator.onLine === false) return; fetch('/api/pinetum/companion.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (!j || !Array.isArray(j.items)) return; COMP = j.items.length || (j.blocks || []).length ? j : null; put('da.conifers.comp.v1', COMP); IX = null; HAY = {}; draw(); }).catch(function () {}); }
  setTimeout(compLoad, 2500); setTimeout(farmLoad, 1600);
  /* a numbered tree of the lists, met when a tree here carries its number (else, with no number, its kind) */
  var compMet = function (it) { return it.no ? REC.some(function (r) { return r.no && String(r.no) === String(it.no); }) : !!(it.l && (GOT[it.l] || recsFor(it.l).length)); };
  function blocksOf() { if (!COMP) return []; var by = {}; (COMP.blocks || []).forEach(function (b) { by[b.id] = { id: b.id, name: b.name || b.id, n: 0, got: 0, kinds: {} }; });
    COMP.items.forEach(function (it) { if (!it.b) return; var b = by[it.b] || (by[it.b] = { id: it.b, name: it.b, n: 0, got: 0, kinds: {} }); b.n++; if (compMet(it)) b.got++; if (it.l) b.kinds[it.l] = 1; });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), undefined, { numeric: true }); }); }
  /* what is still to find: kinds, the 1994 numbers, the crowns, each block */
  function audit() { var L = all(), got = L.filter(function (t) { return GOT[t[0]] || recsFor(t[0]).length; }).length, rows = [];
    rows.push(['kinds', say('KINDS'), got, L.length]);
    if (ARC && ARC.ok) rows.push(['arch', say('1994'), ARC.m.filter(archDone).length, ARC.m.length]);
    if (LID && LID.ok) { var cr = crownRecs(), nm = Object.keys(cr).filter(function (k) { return cr[k].l; }).length; rows.push(['crowns', say('CROWNS'), nm, LID.c.filter(function (c) { return !c.x; }).length]); }
    blocksOf().forEach(function (b) { rows.push(['b:' + b.id, b.name, b.got, b.n]); });
    return '<div class="lga">' + rows.map(function (q) { var left = q[3] - q[2]; return '<button type="button" data-u="' + esc(q[0]) + '"><span>' + esc(q[1]) + '</span><i style="--p:' + (q[3] ? (q[2] / q[3] * 100).toFixed(1) : 0) + '%"></i><b>' + q[2] + '/' + q[3] + '</b></button>'; }).join('') + '</div>'; }
  var vib = function (n) { try { if (navigator.vibrate) navigator.vibrate(n); } catch (e) { /* none */ } };
  var SLOPE = [[0, '#E4E9D8'], [10, '#DEDEC4'], [20, '#CEC09C'], [30, '#B09672'], [45, '#967C5E']];
  /* RECORDS: every record of the pinetum's past, one row closed; opened, each set on or off (1994 now, more as they come), ALL at once */
  var RO = false;
  function recSets() { return ARC && ARC.ok ? [{ k: 'arch', n: say('1994'), on: !!MAP.arch, c: ARC.m.length }] : []; }
  function recRow() { var L = recSets(); if (!L.length) return ''; var on = L.filter(function (q) { return q.on; }).length;
    return '<div class="lgr"><button type="button" class="lgrh" data-k="recs" aria-expanded="' + RO + '"><b>' + esc(say('RECORDS')) + '</b><em>' + on + '/' + L.length + '</em></button>' + (RO ? '<div class="lgrl">' + L.map(function (q) { return '<button type="button" data-k="' + q.k + '" aria-pressed="' + q.on + '"><i></i><b>' + esc(q.n) + '</b><em>' + q.c + '</em></button>'; }).join('') + (L.length > 1 ? '<button type="button" class="lgra" data-k="recall" aria-pressed="' + (on === L.length) + '"><i></i><b>' + esc(say('ALL')) + '</b></button>' : '') + '</div>' : '') + '</div>'; }
  function legend() { var have = {}; REC.forEach(function (r) { if (r.lat != null) have[famOf(r.l)] = 1; }); var V = MAP.view;
    $('#lgt').textContent = say('RAWHITI J. D. (IAN) McKEAN PINETUM'); $('#lgc').innerHTML = '' +
      '<div class="lgv" style="--vi:' + Math.max(0, VIEWS.indexOf(V)) + '">' + VIEWS.map(function (v) { return '<button type="button" data-v="' + v + '" aria-pressed="' + (V === v) + '">' + esc(say(VN[v])) + '</button>'; }).join('') + '</div>' +
      fold('look', say('LAYERS'), LAYERS.filter(function (y) { return !HID[y]; }).length + '/' + LAYERS.length, function () { return '<div class="lgy">' + LAYERS.map(function (y) { return '<button type="button" data-y="' + y + '" aria-pressed="' + !HID[y] + '">' + esc(say(LAYN[y])) + '</button>'; }).join('') + '</div>' + (V === 'land' ? '<div class="lgs"><i style="background:linear-gradient(90deg,' + SLOPE.map(function (q) { return q[1] + ' ' + (q[0] / 45 * 100).toFixed(0) + '%'; }).join(',') + ')"></i><span>0°</span><span>10°</span><span>20°</span><span>30°+</span></div>' : ''); }, 'onm') +
      fold('kinds', say('KINDS'), Object.keys(ix()).filter(function (l) { return GOT[l] || recsFor(l).length; }).length, function () { return (Object.keys(FAM).some(function (f) { return have[f]; }) ? '<div class="lgm">' + Object.keys(FAM).filter(function (f) { return have[f]; }).map(function (f) { return '<button type="button" data-f="' + esc(f) + '" aria-pressed="' + !MAP.fam[f] + '"><i style="background:' + FAM[f] + '"></i>' + esc(f || '?') + '</button>'; }).join('') + '</div>' : '') + audit(); }) + recRow() + timeRow(); }
  /* a closed row: what is in it and how much, one open at a time */
  var FO = ''; function fold(k, w, v, f, c) { return '<div class="lgd ' + (c || '') + '"><button type="button" class="lgdh" data-fo="' + k + '" aria-expanded="' + (FO === k) + '"><b>' + esc(w) + '</b><em>' + v + '</em></button>' + (FO === k ? '<div class="lgf">' + f() + '</div>' : '') + '</div>'; }
  /* the i face: the line to novel.global, what was sent, then the pinetum's facts and every source the map is drawn from */
  var SRC = ['© ESRI · MAXAR · EARTHSTAR', '© OPENSTREETMAP · LINZ · MAPZEN', '© OPENSTREETMAP · OPEN-METEO', 'LINZ LIDAR CC BY 4.0', 'LINZ AERIAL 1984–2026 CC BY 4.0', 'WIKIPEDIA'];
  function sources() { $('#msrc').innerHTML = '<b>' + esc(say('RAWHITI J. D. (IAN) McKEAN PINETUM')) + '</b><span class="lgfx">' + esc(MAP.facts || '') + '</span><a class="gdl" href="/pinetum-guide" target="_blank" rel="noopener">' + esc(say('GUIDE')) + ' ↗</a><b>' + esc(say('SOURCES')) + '</b>' + SRC.map(function (t) { return '<span>' + esc(say(t)) + '</span>'; }).join(''); }
  /* the sheet keeps where each face was read to: opened again, or a face changed, it is where it was left */
  var SHS = {}, lgb = function () { return $('#lg .lgb'); };
  function face(f) { var l = $('#lg'), was = l.dataset.face, b = lgb(); if (b && !l.hidden && was) SHS[was] = b.scrollTop; l.dataset.face = f; $('#ad').setAttribute('aria-expanded', String(f === 'add')); $('#mi').setAttribute('aria-expanded', String(f === 'i')); if (f === 'key') legend(); if (f === 'i') { noteList(); sources(); } if (b) b.scrollTop = SHS[f] || 0; }
  /* the sheet: opened, the map moves out from under it (up on a phone, right on a desk); closed, back. On a phone three heights:
     PEEK (its head and the top), HALF, FULL; its head is pulled live to any of them, a tap on the head between PEEK and HALF, two to FULL */
  var SHO = 0, SHX = 0, SHT = 0, SHD = 'half', SHW = 0;
  var desk = function () { return !!(window.matchMedia && matchMedia('(min-width: 900px) and (hover: hover)').matches); };
  var dpx = function (d) { var H = window.innerHeight || 700, dk = $('#dock').getBoundingClientRect(), top = dk.top > 0 ? dk.top - 8 : H - 90; return d === 'peek' ? 132 : d === 'full' ? Math.max(200, top - 56 - (parseFloat(getComputedStyle(D.documentElement).getPropertyValue('--sat')) || 0)) : Math.min(H * 0.54, 500); };
  function shFly(h) { if ($('#mp').hidden || !MAP.s || desk()) return; var o = Math.min(h, dpx('half')) / 2 / MAP.s; if (Math.abs(o - SHO) * MAP.s < 4) return; fly(MAP.x, MAP.y + (o - SHO), MAP.s, 300); SHO = o; }
  function detent(d, quiet) { var l = $('#lg'); SHD = d; l.style.height = ''; l.dataset.d = d; if (!quiet) vib(5); if (!l.hidden) shFly(dpx(d)); }
  function sheet(on, f) { var l = $('#lg'), open = !l.hidden && !l.classList.contains('go'); if (on == null) on = !open;
    if (on) { if (!$('#tpl').hidden) { $('#tpl').hidden = true; TPE = false; $('#tpb').setAttribute('aria-expanded', 'false'); } SHW = 0; if (!open) { clearTimeout(SHT); l.classList.remove('go'); l.style.transform = ''; l.style.height = ''; l.dataset.d = SHD === 'peek' && f ? 'half' : SHD; SHD = l.dataset.d; l.hidden = false; } face(f || (!open && l.dataset.face === 'add' ? 'key' : l.dataset.face) || 'key'); if (open) { if (f && SHD === 'peek') detent('half'); return; } }
    else { if (!open) return; var b = lgb(); if (b) SHS[l.dataset.face] = b.scrollTop; l.classList.add('go'); clearTimeout(SHT); SHT = setTimeout(function () { l.hidden = true; l.classList.remove('go'); l.style.transform = ''; }, 160); $('#ad').setAttribute('aria-expanded', 'false'); $('#mi').setAttribute('aria-expanded', 'false'); }
    $('#st').setAttribute('aria-expanded', String(!!on)); D.body.classList.toggle('keyon', !!on); vib(6); if ($('#mp').hidden || !MAP.s) return;
    if (on) { var r = l.getBoundingClientRect(), dsk = desk(); SHX = dsk ? -(r.width / 2 + 16) / MAP.s : 0; SHO = dsk ? 0 : Math.min(dpx(SHD), dpx('half')) / 2 / MAP.s; fly(MAP.x + SHX, MAP.y + SHO, MAP.s, 300); }
    else { if (SHO || SHX) fly(MAP.x - SHX, MAP.y - SHO, MAP.s, 300); SHO = SHX = 0; } MAP.dirty = 1; }
  /* a tree's card over the sheet puts the sheet away for a moment; the card closed, the sheet comes back as it was */
  function shAway() { if (!$('#lg').hidden) { SHW = 1; sheet(false); } }
  function shBack() { if (SHW) { SHW = 0; sheet(true); } }
  $('#lg .lgz').addEventListener('click', function () { SHW = 0; sheet(false); });
  (function () { var b = $('#st'), y0 = null, drag = 0; b.addEventListener('pointerdown', function (e) { y0 = e.clientY; drag = 0; try { b.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } });
    b.addEventListener('pointermove', function (e) { if (y0 == null) return; var dy = e.clientY - y0; if (!drag && Math.abs(dy) > 12) { drag = 1; if (dy < 0) sheet(true); else sheet(false); } if (drag && dy < -110 && !$('#lg').hidden && SHD !== 'full') detent('full'); });
    var end = function () { y0 = null; }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
    b.addEventListener('click', function () { if (drag) { drag = 0; return; } SHW = 0; sheet(); }); })();
  $('#mi').addEventListener('click', function () { var l = $('#lg'); if (l.dataset.face === 'i') { face('key'); return; } sheet(true, 'i'); });
  $('#lg').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || b.id === 'ad' || b.id === 'mi' || b.closest('#am') || b.closest('#mif')) return; var u = b.dataset.u;
    if (b.dataset.x) { vib(6); face('key'); return; }
    if (b.dataset.fo) { vib(5); FO = FO === b.dataset.fo ? '' : b.dataset.fo; legend(); return; }
    if (b.dataset.v) { vib(6); MAP.view = b.dataset.v; put('da.conifers.view.v2', MAP.view); viewB(); legend(); MAP.dirty = 1; if (MAP.view === 'photo' && !desk()) { SHW = 0; sheet(false); } return; }
    if (b.dataset.y) { vib(6); if (HID[b.dataset.y]) delete HID[b.dataset.y]; else HID[b.dataset.y] = 1; legend(); MAP.dirty = 1; return; }
    if (u) { sheet(false); if (u === 'arch') { MAP.arch = true; RO = true; if ($('#mp').hidden) showMap(true); MAP.dirty = 1; return; } if (u === 'crowns') { if ($('#mp').hidden) showMap(true); if (MAP.view !== 'land') { MAP.view = 'land'; viewB(); MAP.dirty = 1; } fitAll('fly'); return; } SHOW = 'want'; BLK = u.indexOf('b:') === 0 ? u.slice(2) : null; showMap(false); draw(); return; }
    if (b.dataset.k === 'arch') { vib(6); MAP.arch = !MAP.arch; peek(null); legend(); MAP.dirty = 1; return; } if (b.dataset.k === 'recs') { vib(5); RO = !RO; legend(); return; } if (b.dataset.k === 'recall') { vib(6); var all = recSets().every(function (q) { return q.on; }); MAP.arch = !all; peek(null); legend(); MAP.dirty = 1; return; } var f = b.dataset.f; if (f == null) return; vib(6); if (MAP.fam[f]) delete MAP.fam[f]; else MAP.fam[f] = 1; legend(); MAP.dirty = 1; });
  /* its head pulled: the sheet follows the finger and settles at the nearest height (a flick carries on), below PEEK it goes; a tap outside it on the list brings it down to PEEK; Escape closes it */
  (function () { var l = $('#lg'), h = $('#lg .lgh'), y0 = null, t0 = 0, dy = 0, h0 = 0, lt = 0, lv = 0, ly = 0, tap1 = 0;
    h.addEventListener('pointerdown', function (e) { if (desk() || e.target.closest('button, input, textarea, a')) return; y0 = ly = e.clientY; t0 = lt = Date.now(); dy = 0; lv = 0; h0 = l.getBoundingClientRect().height; try { h.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } });
    h.addEventListener('pointermove', function (e) { if (y0 == null) return; dy = e.clientY - y0; var n = Date.now(); if (n > lt) { lv = (e.clientY - ly) / (n - lt); ly = e.clientY; lt = n; } if (Math.abs(dy) < 4) return; l.classList.add('drag'); var mx = dpx('full'), hh = h0 - dy; if (hh > mx) hh = mx + (hh - mx) / 4; if (hh < 90) hh = 90 - (90 - hh) / 3; l.style.height = Math.round(hh) + 'px'; });
    var end = function () { if (y0 == null) return; var moved = Math.abs(dy) >= 4, v = lv, hh = l.getBoundingClientRect().height; y0 = null; l.classList.remove('drag');
      if (!moved) { var n = Date.now(); if (n - tap1 < 320) { tap1 = 0; detent(SHD === 'full' ? 'half' : 'full'); return; } tap1 = n; setTimeout(function () { if (tap1 === n) { tap1 = 0; detent(SHD === 'peek' ? 'half' : SHD === 'full' ? 'half' : 'peek'); } }, 330); return; }
      var to = hh - v * 200; if (to < 96 && (v > 0.3 || hh < 110)) { l.style.height = ''; SHW = 0; sheet(false); return; }
      var best = 'peek', bd = 1e9; ['peek', 'half', 'full'].forEach(function (d) { var q = Math.abs(dpx(d) - to); if (q < bd) { bd = q; best = d; } }); detent(best); };
    h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    D.addEventListener('pointerdown', function (e) { if (l.hidden || !$('#mp').hidden || e.target.closest('#lg, #dock, #rec')) return; if (!desk() && SHD !== 'peek') detent('peek'); else if (desk()) sheet(false); }, true);
    D.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !l.hidden) sheet(false); }); })();
  /* TIME: the pinetum as it was. Each month the shared record keeps a copy of itself; the slider goes back through them to 1994 (the old
     survey), NOW at the end. In the past the map only shows: nothing can be changed there */
  var SNAPS = get('da.conifers.snaps.v1', []), SNAPT = 0, TMT = 0; if (!Array.isArray(SNAPS)) SNAPS = [];
  function snapsLoad() { if (navigator.onLine === false || Date.now() - SNAPT < 600000) return; SNAPT = Date.now(); fetch('/api/pinetum/snaps', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (!j || !Array.isArray(j.snaps)) return; var was = SNAPS.join(); SNAPS = j.snaps.map(function (x) { return x.k; }).filter(function (k) { return /^\d{4}-\d\d(-\d\d)?$/.test(k); }); put('da.conifers.snaps.v1', SNAPS); if (was !== SNAPS.join() && !$('#lg').hidden && $('#lg').dataset.face === 'key') legend(); }).catch(function () {}); }
  var stops = function () { return (ARC && ARC.ok ? ['1994'] : []).concat(SNAPS, ['NOW']); };
  function timeRow() { snapsLoad(); if (!SNAPS.length) return ''; var L = stops(), at = PAST ? L.indexOf(PAST.k) : L.length - 1; if (at < 0) at = L.length - 1;
    return '<div class="lgw"><div class="lwt">' + L.map(function (k, i) { return i === at ? '<b>' + esc(k === 'NOW' ? say('NOW') : k) + '</b>' : i === 0 || i === L.length - 1 ? '<span>' + esc(k === 'NOW' ? say('NOW') : k) + '</span>' : ''; }).join('') + '</div><input type="range" min="0" max="' + (L.length - 1) + '" step="1" value="' + at + '" aria-label="' + esc(say('TIME')) + '"></div>'; }
  function snapGet(k) { var u = '/api/pinetum/snap-' + k + '.json'; return fetch(u).then(function (r) { if (!r.ok) throw r.status; var c = r.clone(); if (window.caches) caches.open('pinetum-snaps-v1').then(function (ca) { ca.put(u, c); }).catch(function () {}); return r.json(); })
      .catch(function () { return window.caches ? caches.open('pinetum-snaps-v1').then(function (ca) { return ca.match(u); }).then(function (r) { return r ? r.json() : null; }) : null; }); }
  function timeGo(k) { if (k === 'NOW') { if (!PAST) return; REC = PAST.r0; PAST = null; LIDK = ''; D.body.classList.remove('past'); WL = null; NET = null; BYL = null; IX = null; draw(); MAP.dirty = 1; return; }
    var to = function (j) { if (!j) return; var r0 = PAST ? PAST.r0 : REC; PAST = { k: k, r0: r0, ways: Array.isArray(j.ways) ? j.ways : [], cx: Array.isArray(j.cx) ? j.cx : [] }; LIDK = ''; REC = (Array.isArray(j.records) ? j.records : []).map(function (r) { var c = Object.assign({}, r); c.gx = 0; return c; });
      D.body.classList.add('past'); peek(null); WL = null; NET = null; BYL = null; IX = null; if (k === '1994') MAP.arch = true; draw(); MAP.dirty = 1; };
    if (k === '1994') to({ records: [], ways: [] }); else snapGet(k).then(to); }
  $('#lg').addEventListener('input', function (e) { if (e.target.type !== 'range' || !e.target.closest('.lgw')) return; var L = stops(), k = L[+e.target.value] || 'NOW', w = e.target.closest('.lgw').querySelector('.lwt');
    w.innerHTML = L.map(function (q, i) { return q === k ? '<b>' + esc(q === 'NOW' ? say('NOW') : q) + '</b>' : i === 0 || i === L.length - 1 ? '<span>' + esc(q === 'NOW' ? say('NOW') : q) + '</span>' : ''; }).join(''); clearTimeout(TMT); TMT = setTimeout(function () { vib(4); timeGo(k); }, 150); });

  /* one tree, tapped on the map: its own photograph first (or the reference, marked), its name, number, place and height; OPEN, MOVE, ← */
  function peek(id) { if (id && id !== MAP.sel) { var k0 = recOf(id); if (k0 && k0.l && k0.lat != null && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) MAP.kin = { l: k0.l, id: id, m: posOf(k0), t: Date.now() }; } if (!id) MAP.kin = null; MAP.sel = id; MAP.fsel = null; MAP.csel = null; MAP.asel = null; MAP.wsel = null; var p = $('#pk'), r = id && recOf(id); if (!r) { p.hidden = true; MAP.dirty = 1; return; } loadFT([r]); var t = info(r.l), own = r.ph && r.ph[0] && FT[r.ph[0].id], rf = REF[r.l];
    if (r.l && !rf) refOf(r.l).then(function (o) { if (o && REF[r.l] && MAP.sel === id) peek(id); });
    var d = G.at && r.lat != null ? Math.round(metres([G.at.lat, G.at.lon], [r.lat, r.lon])) : null;
    p.classList.remove('all');p.innerHTML = '<button class="pkb" type="button" data-a="x" aria-label="Back">←</button>' + (own ? '<img class="own" src="' + own + '" alt="">' : rf && rf.th ? '<figure class="ref"><img src="' + rf.th + '" alt=""><figcaption>' + esc(say('WIKIPEDIA')) + '</figcaption></figure>' : '<i class="none"></i>') +
      '<div class="pki"><b>' + esc(t[1] || r.l || '?') + '</b><em>' + esc([t[1] ? r.l : '', r.no ? say('NO.') + ' ' + r.no : ''].filter(Boolean).join(' · ')) + '</em><em>' + esc([acc(r), ground(r), d != null ? d + ' M ' + say('AWAY') : ''].filter(Boolean).join(' · ')) + '</em></div>' +
      '<div class="pka"><button type="button" class="ex" data-a="del">' + esc(say('DELETE')) + '</button><button type="button" class="ex" data-a="move">' + esc(say('MOVE')) + '</button><button type="button" class="mo" data-a="more">' + esc(say('MORE')) + '</button><button type="button" data-a="open">' + esc(say('OPEN')) + '</button></div>';
    p.hidden = false; shAway(); MAP.dirty = 1; }
  $('#pk').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var id = MAP.sel;
    if (b.dataset.a === 'cx') { peek(null); shBack(); return; } var wa = b.dataset.a, wi = MAP.wsel;
    if (wa === 'cdel' && MAP.csel) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = say('DELETE') + '?'; return; } vib(10); snap(); cxEdit(MAP.csel, { x: 1 }); peek(null); return; } if (wa === 'credo' && MAP.csel) { crownRedo(MAP.csel); return; }
    if (wa === 'del' && id) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = say('DELETE') + '?'; return; } vib(10); snap(); REC = REC.filter(function (x) { return x.id !== id; }); gone(id); saveRec(); peek(null); draw(); return; }
    if (wa === 'wk' && wi) { if (b.getAttribute('aria-pressed') === 'true') return; vib(6); snap(); wayEdit(wi, { k: b.dataset.k }); peekW(wi); $('#pk').classList.add('all'); return; } if (wa === 'wshape' && wi) { wayDraw(wi); return; }
    if (wa === 'wdel' && wi) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = say('DELETE') + '?'; return; } vib(10); snap(); wayEdit(wi, { x: 1 }); peek(null); return; } if (b.dataset.a === 'cname') { crownRec(MAP.csel); return; } if (b.dataset.a === 'aname') { archRec(MAP.asel); return; }
    if (b.dataset.a === 'fopen') { var fid = MAP.fsel; peek(null); openFeat(fid); return; } if (b.dataset.a === 'fprint' || b.dataset.a === 'fsave') { var fw = featOf(MAP.fsel); if (fw) printWalk(fw, b, b.dataset.a === 'fsave'); return; }
    if (b.dataset.a === 'x') { peek(null); shBack(); } else if (b.dataset.a === 'open') { peek(null); openSheet(id, 'map'); } else if (b.dataset.a === 'more') { vib(5); b.closest('#pk').classList.add('all'); } else if (b.dataset.a === 'move') { peek(null); placeStart(id, 'map'); } });

  /* ───────── placing a tree: the map moves under a cross in the middle; the height there and how far from the GPS fix; SET puts the tree there ───────── */
  function placeStart(id, ret) { var r = recOf(id); if (!r) return; MAP.mode = 'place'; MAP.pid = id; MAP.ret = ret; frame(); var at = r.lat != null ? [r.lat, r.lon] : G.at ? [G.at.lat, G.at.lon] : null;
    if (at) { var m = toM(at[0], at[1]); MAP.x = m[0]; MAP.y = m[1]; } MAP.s = Math.max(MAP.s, 2.2); $('#pl').hidden = false; D.body.classList.add('placing'); placeInfo(); MAP.dirty = 1; }
  function placeInfo() { if (MAP.mode !== 'place') return; var ll = toLL(MAP.x, MAP.y), h = hAt(ll[0], ll[1]), d = G.at ? Math.round(metres([G.at.lat, G.at.lon], ll)) : null;
    $('#plr').textContent = [h != null ? Math.round(h) + ' M' : '', d != null ? d + ' M ' + say('FROM GPS') : ''].filter(Boolean).join(' · '); }
  function placeEnd() { if (MAP.cid) { MAP.cid = null; D.body.classList.remove('credo'); $('#plh').textContent = $('#plh').dataset.w || say('PLACE'); } MAP.mode = null; MAP.pid = null; $('#pl').hidden = true; D.body.classList.remove('placing'); MAP.dirty = 1; }
  function placeCancel() { if (MAP.cid) { var c2 = MAP.cid; placeEnd(); peekC(c2); return; } var id = MAP.pid, ret = MAP.ret; placeEnd(); if (ret === 'sheet') { if (RET !== 'map') showMap(false); openSheet(id, RET); } else peek(id); }
  $('#plx').addEventListener('click', placeCancel);
  $('#plg').addEventListener('click', function () { if (!G.at) return; var m = toM(G.at.lat, G.at.lon); MAP.x = m[0]; MAP.y = m[1]; placeInfo(); MAP.dirty = 1; });
  $('#pls').addEventListener('click', function () { if (MAP.cid) { var cid = MAP.cid, cl = toLL(MAP.x, MAP.y); snap(); cxEdit(cid, { la: +cl[0].toFixed(7), lo: +cl[1].toFixed(7), k: Math.abs((MAP.ck || 1) - 1) < 0.01 ? '' : +MAP.ck.toFixed(3) }); placeEnd(); peekC(cid); vib(8); return; } var r = recOf(MAP.pid); if (!r) return placeEnd(); snap(); r = recOf(MAP.pid); var ll = toLL(MAP.x, MAP.y), h = hAt(ll[0], ll[1]), sc = crownAtW([MAP.x, MAP.y], 6);
    /* set within 6 m of a crown's top: onto the top, the tree that is there */
    if (sc && Math.hypot(sc.m[0] - MAP.x, sc.m[1] - MAP.y) <= 6) { ll = [sc.la, sc.lo]; r.cr = sc.id; r.ch = sc.h; try { if (navigator.vibrate) navigator.vibrate(6); } catch (e) { /* none */ } } else delete r.cr;
    r.lat = +ll[0].toFixed(7); r.lon = +ll[1].toFixed(7); r.acc = null; r.src = 'map'; r.gx = 0; r.gh = h == null ? null : Math.round(h * 10) / 10; r.ed = Date.now(); saveRec(); var id = r.id, ret = MAP.ret; placeEnd();
    if (ret === 'sheet') { if (RET !== 'map') showMap(false); openSheet(id, RET); } else peek(id); });

  /* drag, pinch and wheel move the map, about the point under the fingers; a double tap goes in there, two fingers tapped come out; a fling
     carries on and slows; a tap opens the nearest dot, else the crown under it */
  (function () { var pts = {}, moved = 0, d0 = 0, s0 = 0, a0 = 0, r0 = 0, w0 = 0, wa = null, last = null, gT = 0, two = null, vel = [0, 0, 0];
    var dims = function () { var d = DPR(); return [cv.width / d, cv.height / d]; };
    var world = function (sx, sy) { var w = dims(); return [MAP.x + (sx - w[0] / 2) / MAP.s, MAP.y + (sy - w[1] / 2) / MAP.s]; };
    /* drawing: a point's handle under the finger (to drag it, a double tap takes it away), else a midpoint between two (a tap or drag puts a point there) */
    var vtxAt = function (x, y) { if (!DR || !DR.g.length || DR.k === 'walk') return null; var w = dims(), P = DR.g.map(function (p) { var m = toM(p[0], p[1]); return [(m[0] - MAP.x) * MAP.s + w[0] / 2, (m[1] - MAP.y) * MAP.s + w[1] / 2]; }), bi = -1, bd = 22;
      P.forEach(function (q, i) { var d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) return { i: bi };
      for (var i = 1; i < P.length; i++) { var mx = (P[i - 1][0] + P[i][0]) / 2, my = (P[i - 1][1] + P[i][1]) / 2; if (Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) > 36 && Math.hypot(mx - x, my - y) < 14) return { i: i, mid: 1, ll: [(DR.g[i - 1][0] + DR.g[i][0]) / 2, (DR.g[i - 1][1] + DR.g[i][1]) / 2] }; } return null; };
    var mid = function () { var k = Object.keys(pts), a = pts[k[0]], b = pts[k[1]], rc = cv.getBoundingClientRect(); return [(a[0] + b[0]) / 2 - rc.left, (a[1] + b[1]) / 2 - rc.top]; };
    var gest = function (on) { clearTimeout(gT); if (on) { MAP.gest = 1; MAP.anim = null; MAP.fling = null; MAP.touched = 1; } else gT = setTimeout(function () { MAP.gest = 0; MAP.dirty = 1; }, 160); };
    zoomAt = function (sx, sy, s1, ms) { var w = world(sx, sy), wd = dims(), s = Math.max(0.15, Math.min(12, s1)), x = w[0] - (sx - wd[0] / 2) / s, y = w[1] - (sy - wd[1] / 2) / s; if (ms) fly(x, y, s, ms); else { MAP.x = x; MAP.y = y; MAP.s = s; MAP.dirty = 1; } };
    /* a lift the phone never told of leaves a finger behind, and one finger then pinches: the first finger down starts from none, and none is
       kept once the screen has none on it or the page is left */
    var downT = 0, lift = function () { if (!Object.keys(pts).length) return; pts = {}; wa = null; two = null; moved = 99; if (DR) DR.drag = null; gest(0); MAP.dirty = 1; };
    window.addEventListener('blur', lift); window.addEventListener('pagehide', lift); D.addEventListener('visibilitychange', lift);
    ['touchend', 'touchcancel'].forEach(function (k) { D.addEventListener(k, function (e) { if (e.touches && !e.touches.length) setTimeout(function () { if (Object.keys(pts).length && Date.now() - downT > 60) lift(); }, 50); }, { passive: true }); });
    cv.addEventListener('pointerdown', function (e) { if (e.isPrimary) lift(); downT = Date.now(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } pts[e.pointerId] = [e.clientX, e.clientY]; moved = 0; vel = [0, 0, Date.now()]; gest(1); var k = Object.keys(pts);
      if (DR) DR.drag = null; if (MAP.mode === 'draw' && DR && k.length === 1) { var rq = cv.getBoundingClientRect(), hv = vtxAt(e.clientX - rq.left, e.clientY - rq.top); if (hv) { if (hv.mid) { DR.g.splice(hv.i, 0, hv.ll); DR.pi.splice(hv.i, 0, ''); } DR.drag = hv.i; DR.dm = 0; vib(4); MAP.dirty = 1; } }
      if (k.length === 2) { var a = pts[k[0]], b = pts[k[1]], m = mid(); d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); s0 = MAP.s; wa = world(m[0], m[1]); two = { t: Date.now(), m: m }; a0 = Math.atan2(b[1] - a[1], b[0] - a[0]); if (BRD.p) { r0 = BRD.p.r || 0; w0 = BRD.p.w; } } });
    cv.addEventListener('pointermove', function (e) { if (!pts[e.pointerId]) return; MAP.gestT = Date.now(); clearTimeout(MAP.gT2); MAP.gT2 = setTimeout(function () { MAP.dirty = 1; }, 120); var p = pts[e.pointerId]; pts[e.pointerId] = [e.clientX, e.clientY]; var k = Object.keys(pts);
      if (DR && DR.drag != null && k.length === 1) { var rv = cv.getBoundingClientRect(), wv = world(e.clientX - rv.left, e.clientY - rv.top), lv = toLL(wv[0], wv[1]); DR.g[DR.drag] = [+lv[0].toFixed(7), +lv[1].toFixed(7)]; DR.dm += Math.abs(e.clientX - p[0]) + Math.abs(e.clientY - p[1]); MAP.dirty = 1; return; }
      if (MAP.mode === 'ref' && BRD.p) { if (k.length === 2) { var A = pts[k[0]], B = pts[k[1]]; BRD.p.w = Math.max(20, w0 * Math.hypot(A[0] - B[0], A[1] - B[1]) / (d0 || 1)); BRD.p.r = r0 + Math.atan2(B[1] - A[1], B[0] - A[0]) - a0; }
        else { frame(); var c = toM(BRD.p.la, BRD.p.lo), ll = toLL(c[0] + (e.clientX - p[0]) / MAP.s, c[1] + (e.clientY - p[1]) / MAP.s); BRD.p.la = ll[0]; BRD.p.lo = ll[1]; } moved = 9; MAP.dirty = 1; return; }
      if (k.length === 2 && wa) { var A2 = pts[k[0]], B2 = pts[k[1]], s = Math.max(0.15, Math.min(12, s0 * Math.hypot(A2[0] - B2[0], A2[1] - B2[1]) / (d0 || 1))), m = mid(), wd = dims(); MAP.s = s; MAP.x = wa[0] - (m[0] - wd[0] / 2) / s; MAP.y = wa[1] - (m[1] - wd[1] / 2) / s; if (Math.abs(s / s0 - 1) > 0.04 || Math.hypot(m[0] - two.m[0], m[1] - two.m[1]) > 12) moved = 99; }
      else if (k.length === 1) { var dx = e.clientX - p[0], dy = e.clientY - p[1], nt = Date.now(), dt = Math.max(1, nt - vel[2]); MAP.x -= dx / MAP.s; MAP.y -= dy / MAP.s; moved += Math.abs(dx) + Math.abs(dy); vel = [vel[0] * 0.6 + dx / dt * 0.4, vel[1] * 0.6 + dy / dt * 0.4, nt]; }
      placeInfo(); MAP.dirty = 1; });
    var up = function (e) { var was = !!pts[e.pointerId], n0 = Object.keys(pts).length; delete pts[e.pointerId]; var n = Object.keys(pts).length; if (n < 2) wa = null; if (!n) gest(0); if (!was) return;
      var rc = cv.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top;
      if (DR && DR.drag != null) { var di = DR.drag, dm = DR.dm; DR.drag = null; if (dm < 6) { if (DR.lv && DR.lv.i === di && Date.now() - DR.lv.t < 350) { DR.lv = null; if (DR.g.length > 2) { DR.g.splice(di, 1); DR.pi.splice(di, 1); vib(8); } } else DR.lv = { i: di, t: Date.now() }; } drawInfo(); MAP.dirty = 1; return; }
      /* two fingers tapped together: out by half, about them */
      if (n0 === 2 && two && moved < 12 && Date.now() - two.t < 320 && !MAP.mode) { var tm = two.m; two = null; moved = 99; zoomAt(tm[0], tm[1], MAP.s / 2, 320); return; }
      if (n === 0 && moved > 12 && !MAP.mode && Date.now() - vel[2] < 80 && Math.hypot(vel[0], vel[1]) > 0.25) { MAP.fling = { vx: vel[0], vy: vel[1], t: Date.now() }; MAP.dirty = 1; }
      if (moved > 12 || n || MAP.mode === 'place' || MAP.mode === 'ref') return;
      /* a double tap: in by two, about the tap */
      if (!MAP.mode && last && Date.now() - last.t < 300 && Math.hypot(last.x - x, last.y - y) < 30) { last = null; zoomAt(x, y, MAP.s * 2, 320); return; } last = { t: Date.now(), x: x, y: y };
      /* what was tapped is read off the map as it stands now, not as last drawn */ if (MAP.dirty || (SN && SN.on)) { MAP.gestT = 0; MAP.dirty = 1; paint(); } var best = null, bd = 24; (MAP.dots || []).forEach(function (p) { var dd = Math.hypot(p.x - x, p.y - y); if (dd < bd) { bd = dd; best = p.r; } });
      var d = DPR(), W2 = cv.width / d, H2 = cv.height / d, X = function (m) { return (m[0] - MAP.x) * MAP.s + W2 / 2; }, Y = function (m) { return (m[1] - MAP.y) * MAP.s + H2 / 2; };
      /* drawing: a tap is a point; on a walk, a tap on a tree makes it a stop */
      if (MAP.mode === 'draw') { if (DR.k === 'walk' && best && best.lat != null) drawAdd([best.lat, best.lon], best.id); else drawAdd(toLL(MAP.x + (x - W2 / 2) / MAP.s, MAP.y + (y - H2 / 2) / MAP.s)); return; }
      if (!$('#tpl').hidden) { topOpen(false); return; } if (!$('#lg').hidden && !desk() && SHD !== 'peek') { detent('peek'); return; }
      if (best) { peek(best.id); return; } var f = featAt(x, y, X, Y); if (f) { peekF(f.id); return; }
      if (!$('#pk').hidden) { peek(null); shBack(); return; }
      var am = archAt(x, y, X, Y); if (am) { peekA(am); return; }
      var wp = world(x, y), c = crownAtW(wp, 22 / MAP.s); if (!(c && Math.hypot(wp[0] - c.m[0], wp[1] - c.m[1]) <= c.rm)) { var wy = wayAt(x, y, X, Y); if (wy) { vib(4); peekW(wy.id); return; } } if (c) { var cr = crownRecs()[c.id]; if (cr) peek(cr.id); else peekC(c.id); return; } peek(null); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', function (e) { delete pts[e.pointerId]; if (Object.keys(pts).length < 2) wa = null; if (!Object.keys(pts).length) gest(0); });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); if (MAP.mode === 'ref' && BRD.p) { if (e.shiftKey) BRD.p.r = (BRD.p.r || 0) + e.deltaY / 800; else BRD.p.w = Math.max(20, BRD.p.w * Math.exp(-e.deltaY / 400)); MAP.dirty = 1; return; } var rc = cv.getBoundingClientRect(); gest(1); zoomAt(e.clientX - rc.left, e.clientY - rc.top, MAP.s * Math.exp(-e.deltaY / 400)); gest(0); placeInfo(); MAP.dirty = 1; }, { passive: false }); })();

  /* ───────── the ground's own things, and walks. A track, fence, drain, pond, weed, gate, hazard or anything else: drawn on the map (a point under
     the cross with +, a tap, or walked with GPS on), each a job until DONE. A walk: tap the trees to stop at; ROUTE puts them in the shortest order;
     PRINT gives it on 80 mm, its map, its stops and a code that opens it again on any phone ───────── */
  var FEAT = get('da.conifers.feat.v1', []); if (!Array.isArray(FEAT)) FEAT = [];
  var saveFeat = function () { put('da.conifers.feat.v1', FEAT); keepSoon(); if (!MERGING) pinSoon(); };
  var featOf = function (id) { return FEAT.filter(function (f) { return f.id === id; })[0]; };
  var KIND = { walk: 'line', track: 'line', fence: 'line', drain: 'line', pond: 'area', weed: 'area', gate: 'point', seat: 'point', hazard: 'point', other: 'any' }, KN = Object.keys(KIND);
  var STS = ['OPEN', 'DOING', 'DONE'], PRI = ['SAFETY', 'SOON', 'ROUTINE'], COV = ['<1%', '1–5%', '5–25%', '25–50%', '>50%'];
  var geomOf = function (f) { var g = f.g || [], t = KIND[f.k] || 'any'; return g.length < 2 ? 'point' : t === 'area' && g.length >= 3 ? 'area' : 'line'; };
  var lenOf = function (g) { var d = 0; for (var i = 1; i < g.length; i++) d += metres(g[i - 1], g[i]); return d; };
  var areaOf = function (g) { frame(); return haOf(g.map(function (p) { return toM(p[0], p[1]); })) * 1e4; };
  var mOf = function (m) { return m >= 1000 ? (m / 1000).toFixed(2) + ' KM' : Math.round(m) + ' M'; };
  var sizeOf = function (f) { var k = geomOf(f), a; return k === 'line' ? mOf(lenOf(f.g)) : k === 'area' ? ((a = areaOf(f.g)) >= 1000 ? (a / 1e4).toFixed(2) + ' HA' : Math.round(a) + ' M²') : ''; };
  var mins = function (m, n) { return Math.max(1, Math.round(m / 33 + (n || 0) * 0.5)); };   // the pinetum's own pace: its 1.5 km loop, 45 minutes
  /* a walk's stops: the trees it goes to (as they are now), else as they were when it was made or brought in */
  function stopsOf(f) { var out = []; (f.pi || []).forEach(function (id, i) { if (!id) return; var r = recOf(id), p = f.g[i]; out.push(r ? { id: id, l: r.l, no: r.no, lat: r.lat != null ? r.lat : p[0], lon: r.lat != null ? r.lon : p[1], i: i } : { id: id, l: (f.ss && f.ss[id] || [])[0] || '', no: (f.ss && f.ss[id] || [])[1] || '', lat: p[0], lon: p[1], i: i }); }); return out; }
  var ssOf = function (f) { var o = {}; (f.pi || []).forEach(function (id) { var r = id && recOf(id); if (r) o[id] = [r.l || '', r.no || '']; else if (id && f.ss && f.ss[id]) o[id] = f.ss[id]; }); return o; };

  /* drawing */
  var DR = null;
  function drawStart(k, id) { var f = id && featOf(id); DR = { k: f ? f.k : k, id: f ? f.id : null, g: f ? f.g.slice() : [], pi: f ? (f.pi || f.g.map(function () { return ''; })).slice() : [], gps: false };
    menu(false); peek(null); MAP.mode = 'draw'; frame(); if (DR.g.length) { var m = toM(DR.g[DR.g.length - 1][0], DR.g[DR.g.length - 1][1]); MAP.x = m[0]; MAP.y = m[1]; }
    $('#pl').hidden = false; D.body.classList.add('drawing'); $('#dwx').dataset.sure = ''; $('#dwx').textContent = '←'; drawInfo(); MAP.dirty = 1; }
  function drawInfo() { if (!DR) return; var n = DR.pi.filter(Boolean).length; $('#dwh').textContent = say(DR.k.toUpperCase());
    $('#dwr').textContent = [DR.g.length || '', n ? n + ' ' + say('TREES') : '', DR.g.length > 1 ? sizeOf({ k: DR.k, g: DR.g }) : ''].filter(Boolean).join(' · ');
    $('#dwg').setAttribute('aria-pressed', String(DR.gps)); $('#dwg').textContent = say('GPS'); $('#dws').textContent = say('DONE'); var rd = $('#dwr2'); rd.hidden = !(DR.way && DR.wid) || DR.g.length < 2; $('#dwg').hidden = !rd.hidden; if (rd.dataset.sure !== '1') rd.textContent = say('REDO'); }
  function drawAdd(ll, rid) { if (!DR) return; if (rid && DR.pi.indexOf(rid) >= 0) return; DR.g.push([+ll[0].toFixed(7), +ll[1].toFixed(7)]); DR.pi.push(rid || ''); $('#dwx').dataset.sure = ''; $('#dwx').textContent = '←'; if (navigator.vibrate) navigator.vibrate(6); drawInfo(); MAP.dirty = 1; }
  function drawEnd() { var was = DR; DR = null; MAP.mode = null; $('#pl').hidden = true; D.body.classList.remove('drawing'); if (was && was.gps) gps(false); MAP.dirty = 1; }
  $('#dwa').addEventListener('click', function () { drawAdd(toLL(MAP.x, MAP.y)); });
  $('#dwr2').addEventListener('click', function () { if (!DR) return; if (this.dataset.sure !== '1') { this.dataset.sure = '1'; this.textContent = say('REDO') + '?'; return; } this.dataset.sure = ''; DR.g = []; DR.pi = []; vib(8); drawInfo(); this.hidden = false; MAP.dirty = 1; });
  $('#dwu').addEventListener('click', function () { if (!DR || !DR.g.length) return; DR.g.pop(); DR.pi.pop(); drawInfo(); MAP.dirty = 1; });
  $('#dwg').addEventListener('click', function () { if (!DR) return; DR.gps = !DR.gps; gps(DR.gps); if (DR.gps && G.at) { var m = toM(G.at.lat, G.at.lon); MAP.x = m[0]; MAP.y = m[1]; if (G.at.acc <= 25) drawAdd([G.at.lat, G.at.lon]); } drawInfo(); });
  $('#dwx').addEventListener('click', function () { if (!DR) return; if (DR.way) { var wi = DR.wid; if (!wi && DR.g.length > 1 && this.dataset.sure !== '1') { this.dataset.sure = '1'; this.textContent = '←?'; return; } drawEnd(); if (wi) peekW(wi); return; } var id = DR.id; if (!id && DR.g.length > 1 && this.dataset.sure !== '1') { this.dataset.sure = '1'; this.textContent = '←?'; return; } drawEnd(); if (id) openFeat(id); });
  $('#dws').addEventListener('click', function () { if (!DR) return; if (DR.way) { wayDone(); return; } var d = DR; if (!d.g.length) { drawEnd(); return; } snap(); var f = d.id && featOf(d.id);
    if (!f) { f = { id: uid(), k: d.k, by: ME, n: '', note: '', at: Date.now(), ph: [] }; if (d.k !== 'walk') f.s = 'OPEN'; FEAT.push(f); }
    f.g = d.g; f.pi = d.pi; f.ss = ssOf(f); f.ed = Date.now(); saveFeat(); drawEnd(); openFeat(f.id); });
  /* walked: every good fix 4 m on from the last is a point */
  function walkFix(c) { if (!DR || !DR.gps || c.accuracy > 25) return; var L = DR.g[DR.g.length - 1]; if (!L || metres(L, [c.latitude, c.longitude]) >= 4) { drawAdd([c.latitude, c.longitude]); var m = toM(c.latitude, c.longitude); MAP.x = m[0]; MAP.y = m[1]; } }

  /* the shortest order through a walk's trees: nearest first, then any two legs that cross uncrossed (2-opt), from where one stands if at the pinetum */
  function route(f, quiet) { var S0 = stopsOf(f); if (S0.length < 3) return; frame(); var P = S0.map(function (s) { return toM(s.lat, s.lon); }), n = P.length, d = function (a, b) { return Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]); };
    var st = 0; if (G.at && atSite(G.at.lat, G.at.lon)) { var me = toM(G.at.lat, G.at.lon), bd = 1e12; P.forEach(function (p, i) { var x = Math.hypot(p[0] - me[0], p[1] - me[1]); if (x < bd) { bd = x; st = i; } }); }
    var ord = [st], left = P.map(function (p, i) { return i; }).filter(function (i) { return i !== st; });
    while (left.length) { var a = ord[ord.length - 1], bi = 0; left.forEach(function (j, k) { if (d(a, j) < d(a, left[bi])) bi = k; }); ord.push(left.splice(bi, 1)[0]); }
    for (var better = 1, it = 0; better && it < 60; it++) { better = 0; for (var i = 1; i < n - 1; i++) for (var j = i + 1; j < n; j++) { var A = ord[i - 1], B = ord[i], C = ord[j], E = j + 1 < n ? ord[j + 1] : null;
        if (d(A, C) + (E == null ? 0 : d(B, E)) < d(A, B) + (E == null ? 0 : d(C, E)) - 0.01) { ord = ord.slice(0, i).concat(ord.slice(i, j + 1).reverse(), ord.slice(j + 1)); better = 1; } } }
    if (!quiet) snap(); f.g = ord.map(function (i) { return [S0[i].lat, S0[i].lon]; }); f.pi = ord.map(function (i) { return S0[i].id; }); f.ed = Date.now(); saveFeat(); }

  /* one thing: its kind, name, size, status and priority (a job), how much of the ground (a weed), its stops (a walk), photographs, a note */
  var FC = null;
  function openFeat(id) { var f = featOf(id); if (!f) return; FC = id; $('#fs').hidden = false; D.body.classList.add('in'); $('#fn').value = f.n || ''; $('#fnt').value = f.note || ''; $('#fsk').dataset.all = ''; $('#fdel').dataset.sure = ''; drawFeat(); }
  function closeFeat() { var f = FC && featOf(FC); FC = null; $('#fs').hidden = true; D.body.classList.remove('in'); if (f) { showMap(true); peekF(f.id); } }
  function drawFeat() { var f = FC && featOf(FC); if (!f) return; var walk = f.k === 'walk', S1 = walk ? stopsOf(f) : [], all1 = $('#fsk').dataset.all === '1';
    $('#fsk').innerHTML = (all1 ? KN : [f.k]).map(function (k) { return '<button type="button" data-k="' + k + '"' + (k === f.k ? ' class="on"' : '') + '>' + esc(say(k.toUpperCase())) + '</button>'; }).join('');
    $('#fsm').textContent = [sizeOf(f), walk && f.g.length > 1 ? mins(lenOf(f.g), S1.length) + ' ' + say('MIN') : '', geomOf(f) === 'point' ? f.g[0][0].toFixed(6) + ', ' + f.g[0][1].toFixed(6) : ''].filter(Boolean).join(' · ');
    var prev = null; $('#fst').innerHTML = S1.map(function (s, i) { var t = info(s.l), leg = prev ? Math.round(metres([prev.lat, prev.lon], [s.lat, s.lon])) + ' M' : ''; prev = s;
      return '<li data-i="' + s.i + '"><span><b>' + esc(t[1] || s.l || '?') + '</b><em>' + (t[1] && s.l ? '<i>' + esc(s.l) + '</i>' : '') + (t[1] && s.l && s.no ? ' · ' : '') + (s.no ? esc(say('NO.') + ' ' + s.no) : '') + '</em></span><em>' + leg + '</em><button type="button" aria-label="' + esc(say('DELETE')) + '">×</button></li>'; }).join('');
    $('#fsc').innerHTML = walk ? (S1.length > 2 ? '<button type="button" data-a="route">' + esc(say('ROUTE')) + '</button>' : '') :
      '<button type="button" class="on" data-a="s">' + esc(say(f.s || 'OPEN')) + '</button><button type="button" data-a="p"' + (f.p ? ' class="on"' : '') + '>' + esc(say(f.p || 'PRIORITY')) + '</button>' + (f.k === 'weed' ? '<button type="button" data-a="c"' + (f.c ? ' class="on"' : '') + '>' + esc(f.c || say('COVER')) + '</button>' : '');
    $('#fph').innerHTML = (f.ph || []).map(function (p, i) { return '<figure data-i="' + i + '" style="margin:0;position:relative">' + (FT[p.id] ? '<img src="' + FT[p.id] + '" alt="">' : '<i></i>') + '<button class="px" type="button" aria-label="' + esc(say('DELETE')) + '">×</button></figure>'; }).join('') + '<label class="pa">' + esc(say('PHOTO')) + '<input type="file" accept="image/*" multiple hidden></label>';
    loadFT([f]); $('#fsv').hidden = !walk || !S1.length; $('#fsp').hidden = $('#fsv').hidden || !canPrint(); $('#fsp').textContent = say('PRINT'); $('#fsv').textContent = say('SAVE'); $('#fsh').textContent = say('MOVE'); if ($('#fdel').dataset.sure !== '1') $('#fdel').textContent = say('DELETE'); $('#fsx').textContent = say('DONE'); $('#fn').placeholder = say('NAME'); $('#fnt').placeholder = say('NOTE'); }
  $('#fsk').addEventListener('click', function (e) { var b = e.target.closest('button'), f = featOf(FC); if (!b || !f) return; if (this.dataset.all !== '1') { this.dataset.all = '1'; drawFeat(); return; }
    if (b.dataset.k !== f.k) { snap(); f = featOf(FC); f.k = b.dataset.k; if (f.k === 'walk') delete f.s; else f.s = f.s || 'OPEN'; f.ed = Date.now(); saveFeat(); } this.dataset.all = ''; drawFeat(); });
  $('#fsc').addEventListener('click', function (e) { var b = e.target.closest('button'), f = featOf(FC); if (!b || !f) return; var a = b.dataset.a, nx = function (L, v, none) { var i = L.indexOf(v); return i + 1 < L.length ? L[i + 1] : none ? '' : L[0]; };
    if (a === 'route') { route(f); drawFeat(); return; } snap(); f = featOf(FC);
    if (a === 's') { f.s = nx(STS, f.s || 'OPEN'); if (f.s === 'DONE') f.dn = Date.now(); else delete f.dn; } if (a === 'p') f.p = nx(PRI, f.p, 1); if (a === 'c') f.c = nx(COV, f.c, 1); ['p', 'c'].forEach(function (k) { if (!f[k]) delete f[k]; }); f.ed = Date.now(); saveFeat(); drawFeat(); });
  $('#fst').addEventListener('click', function (e) { var li = e.target.closest('li'), f = featOf(FC); if (!li || !f || !e.target.closest('button')) return; snap(); f = featOf(FC); var i = +li.dataset.i; f.g.splice(i, 1); f.pi.splice(i, 1); f.ed = Date.now(); saveFeat(); drawFeat(); });
  $('#fn').addEventListener('input', function () { var f = featOf(FC); if (f) { f.n = this.value.slice(0, 60); f.ed = Date.now(); saveFeat(); } });
  $('#fnt').addEventListener('input', function () { var f = featOf(FC); if (f) { f.note = this.value.slice(0, 1200); f.ed = Date.now(); saveFeat(); } });
  cams('#fph', '.pa input', function () { return FC; }, function (fid, files) { var f = featOf(fid); if (!f) return; [].reduce.call(files, function (p, fl) { return p.then(function () { return readPhoto(fl).then(function (o) { if (!o) return; var id = uid(); f = featOf(fid) || f; f.ph = (f.ph || []).concat([{ id: id, tag: 'SITE' }]); FT[id] = o.th; keep('f', { id: id, src: o.src, th: o.th, at: Date.now() }); }); }); }, Promise.resolve()).then(function () { f.ed = Date.now(); saveFeat(); drawFeat(); }); });
  $('#fph').addEventListener('click', function (e) { var fg = e.target.closest('figure'), f = featOf(FC); if (!fg || !f || !e.target.closest('.px')) return; snap(); f = featOf(FC); var dp = f.ph.splice(+fg.dataset.i, 1)[0]; if (dp) gone(dp.id); f.ed = Date.now(); saveFeat(); drawFeat(); });
  $('#fsh').addEventListener('click', function () { var id = FC; if (!featOf(id)) return; FC = null; $('#fs').hidden = true; D.body.classList.remove('in'); showMap(true); drawStart(null, id); });
  $('#fsp').addEventListener('click', function () { var f = featOf(FC); if (f) printWalk(f, this); });
  /* SAVE: the same 80 mm paper as an image, opened in a new tab to keep, for when no printer is near */
  $('#fsv').addEventListener('click', function () { var f = featOf(FC); if (f) printWalk(f, this, true); });
  $('#fdel').addEventListener('click', function () { var f = featOf(FC); if (!f) return; if (this.dataset.sure !== '1') { this.dataset.sure = '1'; this.textContent = say('DELETE') + '?'; return; } this.dataset.sure = '';
    snap(); FEAT = FEAT.filter(function (x) { return x.id !== f.id; }); gone(f.id); saveFeat(); FC = null; $('#fs').hidden = true; D.body.classList.remove('in'); showMap(true); peek(null); });
  $('#fsx').addEventListener('click', closeFeat); $('#fsb').addEventListener('click', closeFeat);

  /* one thing, tapped on the map */
  function peekF(id) { var f = featOf(id), p = $('#pk'); if (!f) { p.hidden = true; return; } MAP.sel = null; MAP.wsel = null; MAP.fsel = id; var ph = f.ph && f.ph[0] && FT[f.ph[0].id]; loadFT([f]);
    p.classList.remove('all');p.innerHTML = '<button class="pkb" type="button" data-a="x" aria-label="Back">←</button>' + (ph ? '<img class="own" src="' + ph + '" alt="">' : '<i class="none kd">' + esc(say(f.k.toUpperCase())) + '</i>') +
      '<div class="pki"><b>' + esc(f.n || say(f.k.toUpperCase())) + '</b><em>' + esc([f.n ? say(f.k.toUpperCase()) : '', sizeOf(f), f.k === 'walk' ? stopsOf(f).length + ' ' + say('TREES') : ''].filter(Boolean).join(' · ')) + '</em><em>' + esc([f.s ? say(f.s) : '', f.p ? say(f.p) : '', f.c || ''].filter(Boolean).join(' · ')) + '</em></div>' +
      '<div class="pka">' + (f.k === 'walk' && stopsOf(f).length ? (canPrint() ? '<button type="button" data-a="fprint">' + esc(say('PRINT')) + '</button>' : '<button type="button" data-a="fsave">' + esc(say('SAVE')) + '</button>') : '') + '<button type="button" data-a="fopen">' + esc(say('OPEN')) + '</button></div>';
    p.hidden = false; shAway(); MAP.dirty = 1; }
  /* the nearest thing to a tap: a point, a line, the inside of an area */
  function featAt(x, y, X, Y) { var best = null, bd = 24; FEAT.forEach(function (f) { var g = (f.g || []).map(function (p) { var m = toM(p[0], p[1]); return [X(m), Y(m)]; }); if (!g.length) return; var k = geomOf(f), dd = 1e9;
      if (k === 'point') dd = Math.hypot(g[0][0] - x, g[0][1] - y); else { for (var i = 1; i < g.length + (k === 'area' ? 1 : 0); i++) { var a = g[i - 1], b = g[i % g.length], vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / ((vx * vx + vy * vy) || 1))); dd = Math.min(dd, Math.hypot(a[0] + vx * t - x, a[1] + vy * t - y)); }
        if (k === 'area') { var inn = false; for (var j = 0, l = g.length - 1; j < g.length; l = j++) if ((g[j][1] > y) !== (g[l][1] > y) && x < (g[l][0] - g[j][0]) * (y - g[j][1]) / (g[l][1] - g[j][1]) + g[j][0]) inn = !inn; if (inn) dd = Math.min(dd, 12); } }
      if (dd < bd) { bd = dd; best = f; } }); return best; }

  /* words on the map stand on a halo of the ground under them, never in a box */
  function halo(cx, t, x, y, onPhoto, col) { cx.save(); cx.lineJoin = 'round'; cx.lineWidth = 3; cx.strokeStyle = onPhoto ? 'rgba(20,33,26,.82)' : 'rgba(231,236,228,.92)'; cx.strokeText(t, x, y); cx.fillStyle = col || (onPhoto ? '#EEF1EC' : '#14211A'); cx.fillText(t, x, y); cx.restore(); }
  var HT = {}; function hatch(cx, onPhoto) { var k = onPhoto ? 1 : 0; if (!HT[k]) { var c = D.createElement('canvas'); c.width = c.height = 8; var g = c.getContext('2d'); g.strokeStyle = onPhoto ? 'rgba(238,241,236,.55)' : 'rgba(20,33,26,.38)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-2, 10); g.lineTo(10, -2); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(6, 10); g.lineTo(10, 6); g.stroke(); HT[k] = c; } return cx.createPattern(HT[k], 'repeat'); }
  /* how each is drawn: no colour of alarm; water in the water's grey-green, weeds hatched in ink, the rest in ink */
  function paintFeat(cx, X, Y, onPhoto, S) { var ink = onPhoto ? '#EEF1EC' : '#14211A', wat = onPhoto ? 'rgba(214,228,222,.95)' : '#6F8C80', wd = ink;
    var path = function (g, close) { cx.beginPath(); g.forEach(function (p, i) { var m = toM(p[0], p[1]); cx[i ? 'lineTo' : 'moveTo'](X(m), Y(m)); }); if (close) cx.closePath(); };
    var round = function (f, live) { cx.beginPath(); curve(cx, !live && f.k === 'walk' && f.g.length > 1 ? walkLine(f) : f.g.map(function (p) { return toM(p[0], p[1]); }), X, Y); };
    var one = function (f, live) { var g = f.g || [], k = geomOf(f), sel = f.id === MAP.fsel || live; if (!g.length) return; cx.globalAlpha = f.s === 'DONE' && !sel ? 0.4 : 1; cx.setLineDash([]); cx.lineJoin = 'round'; cx.lineCap = 'round';
      if (k === 'point') { var m = toM(g[0][0], g[0][1]), x = X(m), y = Y(m), r = sel ? 7 : 5; cx.save(); cx.translate(x, y); cx.rotate(Math.PI / 4); if (f.k === 'weed') { cx.strokeStyle = onPhoto ? '#14211A' : '#EEF1EC'; cx.lineWidth = 4; cx.strokeRect(-r, -r, r * 2, r * 2); cx.strokeStyle = ink; cx.lineWidth = 1.6; cx.strokeRect(-r, -r, r * 2, r * 2); } else { cx.fillStyle = f.k === 'pond' || f.k === 'drain' ? wat : ink; cx.fillRect(-r, -r, r * 2, r * 2); cx.strokeStyle = onPhoto ? '#14211A' : '#EEF1EC'; cx.lineWidth = 1.5; cx.strokeRect(-r, -r, r * 2, r * 2); } cx.restore(); }
      else if (k === 'area') { path(g, 1); cx.fillStyle = f.k === 'pond' ? (onPhoto ? 'rgba(214,228,222,.35)' : MAP.view === 'land' ? '#BCD0CB' : 'rgba(111,140,128,.35)') : f.k === 'weed' ? hatch(cx, onPhoto) : onPhoto ? 'rgba(255,255,255,.12)' : 'rgba(20,33,26,.07)'; cx.fill();
        cx.strokeStyle = f.k === 'pond' ? wat : f.k === 'weed' ? wd : ink; cx.lineWidth = sel ? 2.5 : f.k === 'weed' ? 1 : 1.5; if (f.k === 'weed') cx.setLineDash([2, 2]); cx.stroke(); }
      else { if (/^(walk|track|drain)$/.test(f.k)) round(f, live); else path(g); if (f.k === 'walk') { cx.strokeStyle = onPhoto ? 'rgba(20,33,26,.55)' : 'rgba(238,241,236,.9)'; cx.lineWidth = sel ? 8 : 6; cx.stroke(); cx.strokeStyle = onPhoto ? '#EEF1EC' : '#2F4A36'; cx.lineWidth = sel ? 4 : 3; }
        else if (f.k === 'track' && MAP.view === 'land') { cx.strokeStyle = 'rgba(20,33,26,.25)'; cx.lineWidth = sel ? 6.5 : 5; cx.stroke(); cx.strokeStyle = '#FBFCF8'; cx.lineWidth = sel ? 4.5 : 3.2; }
        else if (f.k === 'track') { cx.strokeStyle = ink; cx.lineWidth = sel ? 3 : 2; cx.setLineDash([8, 4]); } else if (f.k === 'fence') { cx.strokeStyle = ink; cx.lineWidth = sel ? 2.6 : 2; cx.setLineDash([0, 5]); }
        else if (f.k === 'drain') { cx.strokeStyle = wat; cx.lineWidth = sel ? 3.5 : 2.5; } else if (f.k === 'weed') { cx.strokeStyle = wd; cx.lineWidth = sel ? 2.5 : 1.6; cx.setLineDash([2, 2]); } else { cx.strokeStyle = ink; cx.lineWidth = sel ? 2.5 : 1.5; } cx.stroke(); }
      cx.setLineDash([]); cx.globalAlpha = 1;
      if (live) { var hp = g.map(function (p) { var m = toM(p[0], p[1]); return [X(m), Y(m)]; }), hl = null; if (DR && DR.k !== 'walk') for (var hi = 1; hi < hp.length; hi++) { var a1 = hp[hi - 1], b1 = hp[hi]; if (Math.hypot(b1[0] - a1[0], b1[1] - a1[1]) > 36) { cx.beginPath(); cx.arc((a1[0] + b1[0]) / 2, (a1[1] + b1[1]) / 2, 3, 0, 7); cx.fillStyle = onPhoto ? 'rgba(246,247,242,.6)' : 'rgba(20,33,26,.3)'; cx.fill(); } }
        hp.forEach(function (q, i) { var on = DR && DR.drag === i; if (!on && hl && Math.hypot(q[0] - hl[0], q[1] - hl[1]) < 9 && i < hp.length - 1) return; hl = q; cx.beginPath(); cx.arc(q[0], q[1], on ? 8 : 5.5, 0, 7); cx.fillStyle = '#F6F7F2'; cx.fill(); cx.strokeStyle = '#14211A'; cx.lineWidth = on ? 2 : 1.5; cx.stroke(); });
        var L = toM(g[g.length - 1][0], g[g.length - 1][1]); cx.beginPath(); cx.moveTo(X(L), Y(L)); cx.lineTo(X([MAP.x, 0]), Y([0, MAP.y])); cx.strokeStyle = onPhoto ? 'rgba(255,255,255,.7)' : 'rgba(20,33,26,.5)'; cx.lineWidth = 1; cx.setLineDash([3, 3]); cx.stroke(); cx.setLineDash([]); }
      if (S > 1.1 && f.n && !live) { var a = toM(g[0][0], g[0][1]); MAP.flab.push([f.n, X(a) + 8, Y(a) - 7]); } };
    MAP.flab = [];
    FEAT.forEach(function (f) { if (DR && DR.id === f.id) return; if (KIND[f.k] === 'line' ? HID.paths : HID.areas) return; one(f, false); }); if (DR) one({ id: '_', k: DR.k, g: DR.g }, true); }
  /* a walk's stops, numbered over the trees */
  function paintStops(cx, X, Y) { var f = DR ? (DR.k === 'walk' ? { g: DR.g, pi: DR.pi } : null) : MAP.fsel && featOf(MAP.fsel); if (!f || (f.k && f.k !== 'walk')) return; cx.font = '600 10px Plex, ui-monospace, monospace'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    stopsOf(f).forEach(function (s, n) { var m = toM(s.lat, s.lon), x = X(m), y = Y(m); cx.beginPath(); cx.arc(x, y, 9, 0, 7); cx.fillStyle = '#14211A'; cx.fill(); cx.strokeStyle = '#EEF1EC'; cx.lineWidth = 1.5; cx.stroke(); cx.fillStyle = '#EEF1EC'; cx.fillText(String(n + 1), x, y + 0.5); }); cx.textBaseline = 'alphabetic'; }


  /* ───────── REF: a photograph of the pinetum's own board, laid under the map to trace its tracks from. Kept on this phone only, never sent, kept
     off the phone or exported (it is the board's maker's). Drag it, pinch it, turn it with two fingers until it sits on the ground; SET ───────── */
  var BRD = { im: null, p: get('da.conifers.board.v1', null), op: 0.55 }; if (BRD.p && typeof BRD.p.op === 'number') BRD.op = BRD.p.op;
  function boardLoad() { if (BRD.im || BRD.p == null) return; one('r', '~board').then(function (v) { if (!v || !v.src) return; var im = new Image(); im.onload = function () { BRD.im = im; MAP.dirty = 1; }; im.src = v.src; }); }
  function paintBoard(cx, X, Y, S, live) { var P = BRD.p, im = BRD.im; if (!P || !im || (!live && !BRD.op)) return; frame(); var c = toM(P.la, P.lo), w = P.w * S, h = w * im.naturalHeight / im.naturalWidth;
    cx.save(); cx.globalAlpha = live ? Math.max(0.45, BRD.op) : BRD.op; cx.translate(X(c), Y(c)); cx.rotate(P.r || 0); cx.drawImage(im, -w / 2, -h / 2, w, h); if (live) { cx.globalAlpha = 1; cx.strokeStyle = '#EEF1EC'; cx.lineWidth = 1.5; cx.setLineDash([6, 4]); cx.strokeRect(-w / 2, -h / 2, w, h); cx.setLineDash([]); } cx.restore(); }
  function boardStart() { menu(false); peek(null); var go = function () { if (!BRD.p) { var ll = toLL(MAP.x, MAP.y); BRD.p = { la: ll[0], lo: ll[1], w: (cv.clientWidth || 360) * 0.9 / MAP.s, r: 0, op: BRD.op }; }
      BRD.was = JSON.stringify(BRD.p); MAP.mode = 'ref'; $('#pl').hidden = false; D.body.classList.add('reffing'); refInfo(); MAP.dirty = 1; };
    if (BRD.im) return go(); var i = $('#rfi'); i.onchange = function () { var f = i.files && i.files[0]; i.value = ''; if (!f) return; var u = URL.createObjectURL(f), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); var src = shrink(im, 2400, 0.85), im2 = new Image(); im2.onload = function () { BRD.im = im2; BRD.p = null; go(); }; im2.src = src; keep('r', { l: '~board', src: src, at: Date.now() }); }; im.src = u; }; i.click(); }
  function refInfo() { $('#rfd').dataset.sure = ''; $('#rfo').textContent = BRD.op ? Math.round(BRD.op * 100) + '%' : say('OFF'); $('#rfd').textContent = say('DELETE'); $('#rfs').textContent = say('SET'); $('#rfh').textContent = say('REF'); }
  function boardEnd(keepIt) { if (!keepIt && BRD.was) BRD.p = JSON.parse(BRD.was); MAP.mode = null; $('#pl').hidden = true; D.body.classList.remove('reffing'); MAP.dirty = 1; }
  $('#rfs').addEventListener('click', function () { BRD.p.op = BRD.op; put('da.conifers.board.v1', BRD.p); boardEnd(true); });
  $('#rfx').addEventListener('click', function () { boardEnd(false); });
  $('#rfo').addEventListener('click', function () { BRD.op = BRD.op >= 0.8 ? 0 : BRD.op === 0 ? 0.3 : BRD.op < 0.5 ? 0.55 : 0.85; $('#rfo').textContent = BRD.op ? Math.round(BRD.op * 100) + '%' : say('OFF'); MAP.dirty = 1; });
  $('#rfd').addEventListener('click', function () { if (this.dataset.sure !== '1') { this.dataset.sure = '1'; this.textContent = say('DELETE') + '?'; return; } this.dataset.sure = ''; drop('r', '~board'); BRD.im = null; BRD.p = null; put('da.conifers.board.v1', null); try { localStorage.removeItem('da.conifers.board.v1'); } catch (e) { /* gone */ } boardEnd(true); });
  /* the + menu: a thing to draw, the jobs and walks so far, and CENTRE (the pinetum's middle set where the map's middle is) */
  function menu(on) { var m = $('#am'), open = !$('#lg').hidden && $('#lg').dataset.face === 'add'; if (on == null) on = !open; $('#ad').setAttribute('aria-expanded', String(!!on)); if (!on) { if (open) sheet(false); return; } peek(null); sheet(true, 'add');
    var jobs = FEAT.filter(function (f) { return f.k !== 'walk' && f.s !== 'DONE'; }).length, walks = FEAT.filter(function (f) { return f.k === 'walk'; }).length, done = FEAT.filter(function (f) { return f.s === 'DONE'; }).length;
    m.innerHTML = '<button type="button" data-w="path">' + esc(say('PATH')) + '</button><i class="sep"></i>' + KN.map(function (k) { return '<button type="button" data-k="' + k + '">' + esc(say(k.toUpperCase())) + '</button>'; }).join('') + '<i class="sep"></i>' +
      (jobs || done ? '<button type="button" data-l="jobs">' + esc(say('JOBS')) + ' ' + jobs + '</button>' : '') + (walks ? '<button type="button" data-l="walks">' + esc(say('WALKS')) + ' ' + walks + '</button>' : '') + '<button type="button" data-r="1">' + esc(say('REF')) + '</button><button type="button" data-c="1">' + esc(say('CENTRE')) + '</button>'; }
  $('#ad').addEventListener('click', function () { if (this.getAttribute('aria-expanded') === 'true') { face('key'); return; } menu(true); });
  $('#am').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.w) { wayDraw(null); return; } if (b.dataset.k) { drawStart(b.dataset.k); return; } if (b.dataset.r) { boardStart(); return; } if (b.dataset.l) { menu(false); listF(b.dataset.l); return; }
    if (b.dataset.c) { if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = say('CENTRE') + '?'; return; } var ll = toLL(MAP.x, MAP.y); put('da.conifers.site.v1', [+ll[0].toFixed(6), +ll[1].toFixed(6)]); put('da.conifers.siteat.v1', Date.now()); C0 = null; frame(); MAP.x = 0; MAP.y = 0; MAP.fc = [0, 0]; MAP.field = null; TT = {}; osm(); terrain(); menu(false); MAP.dirty = 1; } });
  /* JOBS (open first, then by priority, the done ones last) and WALKS, as a list; a tap shows it on the map */
  function listF(w) { var PR = { SAFETY: 0, SOON: 1, ROUTINE: 2 }, L = FEAT.filter(function (f) { return w === 'walks' ? f.k === 'walk' : f.k !== 'walk'; }).sort(function (a, b) { return ((a.s === 'DONE') - (b.s === 'DONE')) || ((a.p ? PR[a.p] : 3) - (b.p ? PR[b.p] : 3)) || (b.ed || 0) - (a.ed || 0); });
    $('#fll').innerHTML = L.map(function (f) { return '<li class="' + (f.s === 'DONE' ? 'done' : '') + '"><button type="button" data-id="' + f.id + '"><b>' + esc(f.n || say(f.k.toUpperCase())) + '</b><em>' + esc(f.s ? say(f.s) : '') + '</em><i>' + esc([f.n ? say(f.k.toUpperCase()) : '', sizeOf(f), f.p ? say(f.p) : '', f.c || ''].filter(Boolean).join(' · ')) + '</i><i>' + esc(day(f.ed || f.at)) + '</i></button></li>'; }).join('');
    $('#fl').hidden = false; D.body.classList.add('in'); }
  $('#flb').addEventListener('click', function () { $('#fl').hidden = true; D.body.classList.remove('in'); });
  $('#fll').addEventListener('click', function (e) { var b = e.target.closest('button'), f = b && featOf(b.dataset.id); if (!f) return; $('#fl').hidden = true; D.body.classList.remove('in'); showMap(true); frame();
    var ms = f.g.map(function (p) { return toM(p[0], p[1]); }), xs = ms.map(function (m) { return m[0]; }), ys = ms.map(function (m) { return m[1]; }); MAP.x = (Math.min.apply(0, xs) + Math.max.apply(0, xs)) / 2; MAP.y = (Math.min.apply(0, ys) + Math.max.apply(0, ys)) / 2;
    MAP.s = Math.max(0.3, Math.min(4, Math.min(cv.clientWidth || 360, (cv.clientHeight || 600) - 220) / (Math.max(40, Math.max.apply(0, xs) - Math.min.apply(0, xs), Math.max.apply(0, ys) - Math.min.apply(0, ys)) * 1.4))); peekF(f.id); });

  /* ───────── a walk on 80 mm: its name, the map of it (the tracks, the water, the land's main contours, the stops numbered), each stop with its
     name, number and the metres from the last, how long, and a code that opens the walk again. Printed by design print, the one print engine ───────── */
  var walkCode = function (f) { var S1 = stopsOf(f); if (!S1.length) return ''; var o = { n: (f.n || '').slice(0, 40), s: S1.map(function (s) { return [s.l, s.no || '', +s.lat.toFixed(6), +s.lon.toFixed(6)]; }) };
    var j = JSON.stringify(o); if (j.length > 1400) return ''; return btoa(unescape(encodeURIComponent(j))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  function qrLoad() { if (window.qrcode) return Promise.resolve(window.qrcode); return new Promise(function (res) { var sc = D.createElement('script'); sc.src = '/vendor/qrcode.js'; sc.onload = function () { res(window.qrcode || null); }; sc.onerror = function () { res(null); }; D.head.appendChild(sc); }); }
  function walkCanvas(f, qr) { var S1 = stopsOf(f), W = 576, pad = 20, len = lenOf(f.g); frame();
    var ms = f.g.map(function (p) { return toM(p[0], p[1]); }), xs = ms.map(function (m) { return m[0]; }), ys = ms.map(function (m) { return m[1]; }), x0 = Math.min.apply(0, xs) - 40, x1 = Math.max.apply(0, xs) + 40, y0 = Math.min.apply(0, ys) - 40, y1 = Math.max.apply(0, ys) + 40;
    var mw = W - 2 * pad, mh = Math.round(Math.max(320, Math.min(760, mw * (y1 - y0) / (x1 - x0)))), k = Math.min(mw / (x1 - x0), mh / (y1 - y0)), ox = pad + (mw - (x1 - x0) * k) / 2, oy = 0;
    var head = 118, listH = S1.length * 66 + 20, foot = qr ? 214 : 50, H = head + mh + 24 + listH + foot, c = D.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#000'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.font = '600 34px Pop, system-ui, sans-serif'; g.fillText((f.n || say('WALK')).slice(0, 26), pad, 52); g.font = '500 19px Plex, ui-monospace, monospace';
    g.fillText([mOf(len), mins(len, S1.length) + ' ' + say('MIN'), S1.length + ' ' + say('TREES'), day(Date.now()).toUpperCase()].join(' · '), pad, 88);
    oy = head; var MX = function (m) { return ox + (m[0] - x0) * k; }, MY = function (m) { return oy + (mh - (y1 - y0) * k) / 2 + (m[1] - y0) * k; };
    g.save(); g.beginPath(); g.rect(pad, oy, mw, mh); g.clip();
    var F = MAP.field && MAP.field.lines ? MAP.field : null; if (F) { g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); F.lines.forEach(function (q) { if (!q.m) return; q.p.forEach(function (m, i) { g[i ? 'lineTo' : 'moveTo'](MX(m), MY(m)); }); }); g.stroke(); }
    var pth = function (gg, close) { g.beginPath(); gg.forEach(function (p, i) { var m = toM(p[0], p[1]); g[i ? 'lineTo' : 'moveTo'](MX(m), MY(m)); }); if (close) g.closePath(); };
    FEAT.forEach(function (o) { if (o === f || !o.g || o.g.length < 2) return; var kk = geomOf(o); g.setLineDash(o.k === 'track' ? [10, 6] : o.k === 'fence' ? [2, 6] : []); g.lineWidth = o.k === 'track' ? 3 : 2; g.strokeStyle = '#000';
      if (o.k === 'track' || o.k === 'pond' || o.k === 'drain' || o.k === 'fence') { pth(o.g, kk === 'area'); g.stroke(); } }); g.setLineDash([]);
    g.lineJoin = 'round'; g.lineCap = 'round'; pth(f.g); g.lineWidth = 6; g.strokeStyle = '#000'; g.stroke();
    g.font = '600 17px Plex, ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    S1.forEach(function (s, n) { var m = toM(s.lat, s.lon), x = MX(m), y = MY(m); g.beginPath(); g.arc(x, y, 15, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#000'; g.stroke(); g.fillStyle = '#000'; g.fillText(String(n + 1), x, y + 1); });
    g.restore(); g.lineWidth = 2; g.strokeStyle = '#000'; g.strokeRect(pad, oy, mw, mh);
    /* north, and a scale */
    var nx = W - pad - 26, ny = oy + 16; g.fillStyle = '#fff'; g.fillRect(nx - 16, ny - 6, 32, 56); g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx - 9, ny + 26); g.lineTo(nx + 9, ny + 26); g.closePath(); g.fillStyle = '#000'; g.fill(); g.font = '600 16px Plex, ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText('N', nx, ny + 30);
    var bar = [20, 50, 100, 200, 500].filter(function (v) { return v * k > 70; })[0] || 500; g.fillStyle = '#fff'; g.fillRect(pad + 4, oy + mh - 48, bar * k + 16, 36); g.fillStyle = '#000'; g.fillRect(pad + 12, oy + mh - 22, bar * k, 4); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(bar + ' M', pad + 12, oy + mh - 28);
    /* the stops */
    var y = oy + mh + 44, prev = null; S1.forEach(function (s, n) { var t = info(s.l), leg = prev ? Math.round(metres([prev.lat, prev.lon], [s.lat, s.lon])) + ' M' : ''; prev = s;
      g.beginPath(); g.arc(pad + 15, y - 6, 15, 0, 7); g.lineWidth = 3; g.strokeStyle = '#000'; g.stroke(); g.font = '600 17px Plex, ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n + 1), pad + 15, y - 5); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.font = '600 23px Pop, system-ui, sans-serif'; g.fillText((t[1] || s.l || '?').slice(0, 30), pad + 42, y); var lx = pad + 42; if (t[1] && s.l) { g.font = 'italic 400 18px Pop, system-ui, sans-serif'; g.fillText(s.l.slice(0, 34), lx, y + 27); lx += g.measureText(s.l.slice(0, 34)).width; } g.font = '500 17px Plex, ui-monospace, monospace'; var rest = [s.no ? say('NO.') + ' ' + s.no : '', leg].filter(Boolean).join(' · '); if (rest) g.fillText((lx > pad + 42 ? ' · ' : '') + rest, lx, y + 27); y += 66; });
    if (qr) { var u = location.origin + '/conifers#w=' + qr; try { var q = window.qrcode(0, 'M'); q.addData(u); q.make(); var n = q.getModuleCount(), px = Math.floor(190 / n), qx = pad, qy = H - 204; g.fillStyle = '#000'; for (var r = 0; r < n; r++) for (var cc = 0; cc < n; cc++) if (q.isDark(r, cc)) g.fillRect(qx + cc * px, qy + r * px, px, px); } catch (e) { /* no code; the walk is on the paper */ } }
    return c; }
  function printWalk(f, b, saveIt) { var code = walkCode(f), fonts = function () { try { return Promise.all(['600 34px Pop', 'italic 400 18px Pop', '600 17px Plex', '500 17px Plex'].map(function (x) { return D.fonts.load(x); })).catch(function () {}); } catch (e) { return Promise.resolve(); } };
    Promise.all([code ? qrLoad() : Promise.resolve(null), fonts()]).then(function (a) { var ok = a[0]; var c = walkCanvas(f, ok ? code : ''), u = c.toDataURL('image/png');
      if (saveIt) { c.toBlob(function (bl) { if (!bl) return; var url = URL.createObjectURL(bl), a = D.createElement('a'); a.href = url; a.download = ((f.n || say('WALK')).replace(/[^\w -]+/g, '').trim() || 'walk') + '.png'; a.target = '_blank'; a.rel = 'noopener'; D.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 60000); }, 'image/png'); return; }
      try { localStorage.setItem('da.dp.in', u); } catch (e) { try { localStorage.setItem('da.dp.in', c.toDataURL('image/jpeg', 0.92)); } catch (e2) { if (b) b.textContent = say('FULL'); return; } }
      location.href = '/studio?from=aura&only=print#print'; }); }
  MAP.dirty = 1;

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
  /* NZTM2000 (EPSG:2193), the grid New Zealand's councils and LINZ use: transverse Mercator on GRS80 about 173°E */
  function nztm(la, lo) { var a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep = e2 / (1 - e2), ph = la * Math.PI / 180, sn = Math.sin(ph), cs = Math.cos(ph), tn = Math.tan(ph);
    var N = a / Math.sqrt(1 - e2 * sn * sn), T = tn * tn, C = ep * cs * cs, A = cs * (lo - 173) * Math.PI / 180, e4 = e2 * e2, e6 = e4 * e2;
    var M = a * ((1 - e2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * ph - (3 * e2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * ph) + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * ph) - 35 * e6 / 3072 * Math.sin(6 * ph));
    var E = 1600000 + k0 * N * (A + (1 - T + C) * Math.pow(A, 3) / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep) * Math.pow(A, 5) / 120);
    var Nn = 10000000 + k0 * (M + N * tn * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * Math.pow(A, 4) / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep) * Math.pow(A, 6) / 720)); return [Math.round(E * 10) / 10, Math.round(Nn * 10) / 10]; }
  var iso = function (t) { if (!t) return ''; var d = new Date(t), o = -d.getTimezoneOffset(), z = function (n) { return (n < 10 ? '0' : '') + n; }; return new Date(t + o * 6e4).toISOString().slice(0, 19) + (o >= 0 ? '+' : '-') + z(Math.floor(Math.abs(o) / 60)) + ':' + z(Math.abs(o) % 60); };
  var xml = function (v) { return String(v == null ? '' : v).replace(/[<>&"']/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]; }); };
  var gnd = function (r) { if (r.lat == null) return ''; var h = hAt(r.lat, r.lon); return h == null ? '' : Math.round(h * 10) / 10; };
  /* everything, as files: the photographs named by tree and what they show; a table as before; the same as Darwin Core (what botanic gardens and
     GBIF read); the map as GeoJSON and as GPX (trees as waypoints, walks and the way walked as tracks); all of it as one .json IMPORT reads back */
  function build(withPhotos) { var en = new TextEncoder(), files = [], seq = {}, recs = REC.map(function (r) { return JSON.parse(JSON.stringify(r)); }), feats = JSON.parse(JSON.stringify(FEAT)), jobs = [], sp = [];
    recs.forEach(function (r) { (r.ph || []).forEach(function (p) { var k = (r.no || r.id) + '_' + safe(r.l || 'unknown') + '_' + p.tag; seq[k] = (seq[k] || 0) + 1; p.f = 'photos/' + k + (seq[k] > 1 ? '-' + seq[k] : '') + '.jpg';
      if (withPhotos) jobs.push(one('f', p.id).then(function (v) { if (v) files.push({ n: p.f, d: b64(v.src) }); })); }); });
    feats.forEach(function (o) { (o.ph || []).forEach(function (p, i) { p.f = 'photos/' + o.k + '_' + safe(o.n || o.id) + '_' + (i + 1) + '.jpg'; if (withPhotos) jobs.push(one('f', p.id).then(function (v) { if (v) files.push({ n: p.f, d: b64(v.src) }); })); }); });
    if (withPhotos) jobs.push(each('p', function (v) { var f = 'photos/species_' + safe(v.l) + '.jpg'; sp.push({ l: v.l, f: f }); files.push({ n: f, d: b64(v.src) }); }));
    return Promise.all(jobs).then(function () {
      var head = ['id', 'latin', 'common', 'family', 'sign_no', 'lat', 'lon', 'gps_m', 'alt_m', 'ground_m', 'where_from', 'met', 'note', 'photos', 'nztm_e', 'nztm_n', 'status', 'health', 'label', 'id_by', 'girth_cm', 'sign_name', 'phone'];
      var rows = recs.map(function (r) { var t = info(r.l), g = r.lat != null ? nztm(r.lat, r.lon) : ['', '']; return [r.id, r.l, t[1], t[2], r.no, r.lat, r.lon, r.acc, r.alt, gnd(r), r.src || '', iso(r.at), r.note, (r.ph || []).map(function (p) { return p.tag + ':' + p.f; }).join(' '), g[0], g[1], r.st, r.cd, r.lb, r.vf, r.gi, r.vt, r.by].map(csvq).join(','); });
      /* Darwin Core: one living tree a row; the radius is what this phone was 95 in 100 sure of */
      var dh = ['occurrenceID', 'basisOfRecord', 'catalogNumber', 'scientificName', 'verbatimIdentification', 'identificationQualifier', 'identificationVerificationStatus', 'vernacularName', 'family', 'eventDate', 'decimalLatitude', 'decimalLongitude', 'geodeticDatum', 'coordinateUncertaintyInMeters', 'georeferenceSources', 'georeferencedDate', 'minimumElevationInMeters', 'maximumElevationInMeters', 'occurrenceStatus', 'degreeOfEstablishment', 'pathway', 'country', 'countryCode', 'stateProvince', 'locality', 'occurrenceRemarks', 'associatedMedia', 'verbatimCoordinates', 'verbatimCoordinateSystem', 'organismID', 'recordedBy', 'kingdom', 'taxonRank', 'license', 'datasetName', 'dynamicProperties'];
      var dw = recs.map(function (r) { var t = info(r.l), h = gnd(r), g = r.lat != null ? nztm(r.lat, r.lon) : null, src = { gps: 'GPS (phone, averaged)', map: 'aerial photograph (Esri World Imagery)', photo: 'photograph EXIF GPS', lidar: 'LINZ LiDAR canopy (1 m, 2025), crown top' }[r.src] || ''; var lc = linkOf(r);
        return [r.id, 'LivingSpecimen', r.no, r.l, r.vt, r.vf === 'CF.' ? 'cf.' : '', r.vf === 'CHECKED' ? '1' : r.vf === 'BY SIGN' ? '0' : '', t[1], t[2], iso(r.at), r.lat != null ? r.lat.toFixed(6) : '', r.lon != null ? r.lon.toFixed(6) : '', r.lat != null ? 'EPSG:4326' : '', r.lat == null ? '' : r.src === 'map' ? 5 : r.acc != null ? Math.max(3, Math.round(r.acc)) : '',
          src, r.lat != null ? iso(r.gt || r.ed || r.at) : '', h, h, r.st === 'MISSING' || r.st === 'DEAD' ? 'absent' : 'present', 'cultivated', 'horticulture', 'New Zealand', 'NZ', 'Manawatū-Whanganui', 'Rawhiti J. D. (Ian) McKean Pinetum, Renfrew Road, Rangiwahia',
          [r.note, r.st ? 'status ' + r.st.toLowerCase() : '', r.cd ? 'health ' + r.cd.toLowerCase() : '', r.lb ? 'label ' + r.lb.toLowerCase() : '', r.gi ? 'girth ' + r.gi + ' cm at 1.4 m' : ''].filter(Boolean).join('; '), (r.ph || []).map(function (p) { return p.f; }).join(' | '), g ? g[0] + ' ' + g[1] : '', g ? 'NZTM2000 (EPSG:2193)' : '', lc ? 'crown:' + lc.id : '', r.by || '', 'Plantae', r.l && r.l.indexOf(' ') > 0 ? 'species' : r.l ? 'genus' : '', 'CC-BY-4.0', 'Rawhiti J. D. (Ian) McKean Pinetum walk', lc || r.hm || (r.ob || []).length ? JSON.stringify({ crownHeightInMeters: lc ? lc.h : undefined, crownDiameterInMeters: lc ? Math.round(lc.rm * 20) / 10 : undefined, heightInMeters: r.hm ? +r.hm : undefined, accession1994: r.ar ? r.no : undefined, seen: (r.ob || []).length ? r.ob.map(function (o) { return iso(o.at).slice(0, 10) + ' ' + o.c.toLowerCase() + (o.t ? ': ' + o.t : ''); }) : undefined }) : ''].map(csvq).join(','); });
      var found = Object.keys(GOT).map(function (l) { var t = info(l); return [l, t[1], t[2], iso(GOT[l]), recsFor(l).length].map(csvq).join(','); });
      var gj = { type: 'FeatureCollection', features: recs.filter(function (r) { return r.lat != null; }).map(function (r) { var t = info(r.l); return { type: 'Feature', geometry: { type: 'Point', coordinates: r.alt != null ? [r.lon, r.lat, r.alt] : [r.lon, r.lat] }, properties: { id: r.id, latin: r.l, common: t[1], family: t[2], sign_no: r.no, gps_m: r.acc, where_from: r.src, met: iso(r.at), note: r.note, ground_m: gnd(r), status: r.st, health: r.cd, label: r.lb, id_by: r.vf, girth_cm: r.gi, photos: (r.ph || []).map(function (p) { return p.f; }) } }; }) };
      feats.forEach(function (o) { var k = geomOf(o), c = o.g.map(function (p) { return [p[1], p[0]]; }); gj.features.push({ type: 'Feature', geometry: k === 'point' ? { type: 'Point', coordinates: c[0] } : k === 'area' ? { type: 'Polygon', coordinates: [c.concat([c[0]])] } : { type: 'LineString', coordinates: c },
        properties: { id: o.id, kind: o.k, name: o.n, note: o.note, status: o.s, priority: o.p, cover: o.c, size: sizeOf(o), stops: o.k === 'walk' ? stopsOf(o).map(function (st) { return st.l + (st.no ? ' ' + st.no : ''); }) : undefined, made: iso(o.at), done: iso(o.dn), photos: (o.ph || []).map(function (p) { return p.f; }) } }); });
      if (TRK.length > 1) gj.features.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: TRK.map(function (p) { return [p[1], p[0]]; }) }, properties: { kind: 'walked' } });
      frame(); var hh = hull(recs.filter(function (r) { return r.lat != null && atSite(r.lat, r.lon); }).map(function (r) { return toM(r.lat, r.lon); })); if (hh) { var ring = hh.map(function (m) { var ll = toLL(m[0], m[1]); return [+ll[1].toFixed(7), +ll[0].toFixed(7)]; }); ring.push(ring[0]); gj.features.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: { kind: 'area', ha: +haOf(hh).toFixed(2) } }); }
      var gx = '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="conifers" xmlns="http://www.topografix.com/GPX/1/1">\n' +
        recs.filter(function (r) { return r.lat != null; }).map(function (r) { var t = info(r.l); return '<wpt lat="' + r.lat.toFixed(7) + '" lon="' + r.lon.toFixed(7) + '">' + (gnd(r) !== '' ? '<ele>' + gnd(r) + '</ele>' : '') + '<time>' + new Date(r.at).toISOString() + '</time><name>' + xml(r.no || shortName(r.l)) + '</name><desc>' + xml([r.l, t[1]].filter(Boolean).join(' · ')) + '</desc><type>tree</type></wpt>'; }).join('\n') + '\n' +
        feats.filter(function (o) { return geomOf(o) === 'point'; }).map(function (o) { return '<wpt lat="' + o.g[0][0] + '" lon="' + o.g[0][1] + '"><name>' + xml(o.n || o.k) + '</name><desc>' + xml(o.note) + '</desc><type>' + o.k + '</type></wpt>'; }).join('\n') + '\n' +
        feats.filter(function (o) { return geomOf(o) !== 'point'; }).map(function (o) { var g = geomOf(o) === 'area' ? o.g.concat([o.g[0]]) : o.g; return '<trk><name>' + xml(o.n || o.k) + '</name><type>' + o.k + '</type><trkseg>' + g.map(function (p) { return '<trkpt lat="' + p[0] + '" lon="' + p[1] + '"/>'; }).join('') + '</trkseg></trk>'; }).join('\n') + '\n' +
        (TRK.length > 1 ? '<trk><name>walked</name><trkseg>' + TRK.map(function (p, i) { return (i && p[2] - TRK[i - 1][2] > 300 ? '</trkseg><trkseg>' : '') + '<trkpt lat="' + p[0] + '" lon="' + p[1] + '"><time>' + new Date(p[2] * 1000).toISOString() + '</time></trkpt>'; }).join('') + '</trkseg></trk>\n' : '') + '</gpx>\n';
      var B = '\uFEFF';
      files.unshift({ n: 'trees.csv', d: en.encode(B + head.join(',') + '\n' + rows.join('\n') + '\n') }, { n: 'occurrence.csv', d: en.encode(B + dh.join(',') + '\n' + dw.join('\n') + '\n') }, { n: 'found.csv', d: en.encode(B + 'latin,common,family,found,trees\n' + found.join('\n') + '\n') },
        { n: 'trees.geojson', d: en.encode(JSON.stringify(gj, null, 1)) }, { n: 'conifers.gpx', d: en.encode(gx) },
        { n: 'conifers.json', d: en.encode(JSON.stringify({ v: 2, made: iso(Date.now()), centre: centre(), site: get('da.conifers.site.v1', null), records: recs, found: GOT, mine: MINE, feat: feats, species: sp, track: TRK, ground: MAP.ground || get('da.conifers.ground.v1', {}).e || [], elev: get('da.conifers.elev.v1', {}) })) });
      return files; }); }
  function save(blob, name) { var u = URL.createObjectURL(blob), a = D.createElement('a'); a.href = u; a.download = name; a.target = '_blank'; a.rel = 'noopener'; D.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }
  /* EXPORT opens the ways out: ZIP (everything), GPX, CSV (Darwin Core), GEOJSON; KEY, this phone's key to what is kept off it; the space used */
  $('#out').addEventListener('click', function () { var m = $('#om'), on = m.hidden; m.hidden = !on; this.setAttribute('aria-expanded', String(on)); if (!on) return; keyB();
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { $('#mb').textContent = e && e.usage ? Math.round(e.usage / 1048576) + ' MB' : ''; }).catch(function () {}); });
  $('#om').addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (!b || b.disabled) return; var x = b.dataset.x, dt = new Date().toISOString().slice(0, 10); b.disabled = true;
    build(x === 'zip').then(function (fs) { var by = {}; fs.forEach(function (f) { by[f.n] = f.d; });
      if (x === 'zip') { save(zip(fs), 'conifers-' + dt + '.zip'); put('da.conifers.out.v1', Date.now()); }
      else save(new Blob([x === 'gpx' ? by['conifers.gpx'] : x === 'csv' ? by['occurrence.csv'] : by['trees.geojson']], { type: x === 'gpx' ? 'application/gpx+xml' : x === 'csv' ? 'text/csv' : 'application/geo+json' }), 'conifers-' + dt + '.' + x);
      b.disabled = false; draw(); }, function () { b.disabled = false; }); });

  /* ───────── kept off the phone too: everything, and every photograph, in novel.global's store under this phone's own key (no name, no account;
     only someone with the key reads it back). KEY shows it; another phone's key put there brings that phone's work here, and both keep to one ───────── */
  var KEY = get('da.conifers.key.v1', ''); if (!/^[a-z0-9]{26}$/.test(KEY)) { KEY = ''; try { KEY = Array.from(crypto.getRandomValues(new Uint8Array(26)), function (n) { return 'abcdefghijklmnopqrstuvwxyz0123456789'[n % 36]; }).join(''); } catch (e) { /* none: nothing kept off the phone */ } if (KEY) put('da.conifers.key.v1', KEY); }
  var KEPT = get('da.conifers.kept.v1', {}), keepT = 0, keeping = 0;
  /* what was deleted here stays deleted when another phone on the same KEY still holds it */
  var goneM = function () { var g = get('da.conifers.gone.v2', {}); return g && typeof g === 'object' && !Array.isArray(g) ? g : {}; };
  function gone(id) { var g = goneM(); g[id] = Date.now(); put('da.conifers.gone.v2', g); }
  var dead = function (o, g) { return g[o.id] && (o.ed || 0) <= g[o.id]; };
  var MERGING = 0, DIRTY = 1, ETAG = '';
  function keepSoon() { if (MERGING) return; DIRTY = 1; clearTimeout(keepT); keepT = setTimeout(keepNow, 12000); }
  /* the photographs another phone kept, fetched once each, by id */
  function pull(ids, k) { return ids.reduce(function (pr, id) { return pr.then(function () { return one('f', id).then(function (have) { if (have) return;
      return (k === '@' ? fetch('/api/pinetum/p-' + id + '.jpg') : fetch('/api/keep/' + k + '/p-' + id + '.jpg').then(function (r) { return r.ok ? r : fetch('/api/pinetum/p-' + id + '.jpg'); })).then(function (r) { return r.ok ? r.blob() : null; }).then(function (bl) { if (!bl) return; return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { var src = fr.result, im = new Image(); im.onload = function () { FT[id] = shrink(im, 200, 0.72); keep('f', { id: id, src: src, th: FT[id], at: Date.now() }); KEPT[id] = 1; res(); }; im.onerror = res; im.src = src; }; fr.onerror = res; fr.readAsDataURL(bl); }); }); }).catch(function () {}); }); }, Promise.resolve()).then(function () { put('da.conifers.kept.v1', KEPT); }); }
  var took = function (j) { if (!j || !Array.isArray(j.records) || PAST) return; MERGING = 1; var need; try { need = merge(j); } finally { MERGING = 0; } draw(); MAP.dirty = 1; if (FC) drawFeat(); if (need.length) pull(need, KEY).then(function () { draw(); MAP.dirty = 1; }); };
  /* KEEP: everything here goes off the phone under the KEY; the server lays it over what other phones on the same KEY kept and sends the
     whole back, so five phones on one KEY each hold everyone's trees, things and photographs */
  function keepNow() { if (!KEY || keeping || navigator.onLine === false) return; keeping = 1; DIRTY = 0; var base = '/api/keep/' + KEY + '/';
    fetch(base + 'conifers.json', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ v: 2, at: Date.now(), records: REC, found: GOT, unfound: UNGOT, mine: MINE, feat: FEAT, tracks: (function () { var o = {}; o[ME] = TRK.slice(-12000); return o; })(), site: get('da.conifers.site.v1', null), siteAt: get('da.conifers.siteat.v1', 0), gone: goneM(), notes: NOTES }) })
      .then(function (r) { if (!r.ok) throw r.status; ETAG = r.headers.get('etag') || ''; put('da.conifers.keptat.v1', Date.now()); return r.json(); }).then(function (j) { took(j);
        var want = []; REC.concat(FEAT).forEach(function (o) { (o.ph || []).forEach(function (p) { if (!KEPT[p.id]) want.push(p.id); }); });
        return want.slice(0, 30).reduce(function (pr, id) { return pr.then(function () { return one('f', id).then(function (v) { if (!v) return; return fetch(base + 'p-' + id + '.jpg', { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: b64(v.src) }).then(function (r2) { if (r2.ok) { KEPT[id] = 1; put('da.conifers.kept.v1', KEPT); } }); }); }); }, Promise.resolve()).then(function () { if (want.length > 30) keepSoon(); }); })
      .catch(function () { DIRTY = 1; }).then(function () { keeping = 0; keyB(); if (PIND) pinNow(); }); }
  /* ───────── THE PINETUM'S OWN RECORD: every tree met inside the pinetum also goes to the record everyone shares (approved by default), and
     everyone's comes back here; only trees, what was seen on them and their photographs: never notes, walks or ticks, and nothing met elsewhere ───────── */
  var PETAG = '', PKEPT = get('da.conifers.pkept.v1', {}), pining = 0; PST = get('da.conifers.pst.v1', {}) || {};
  var inBox = function (la, lo) { return Math.abs(la + 39.8784) <= 0.02 && Math.abs(lo - 175.9652) <= 0.025; }, inPin = function (r) { return r && r.lat != null && inBox(r.lat, r.lon); }, inPinF = function (f) { return f && Array.isArray(f.g) && f.g.length && f.g.every(function (p) { return inBox(p[0], p[1]); }); };
  FEAT.forEach(function (f) { if (f && !f.by) f.by = ME; });
  function pinTook(j) { if (!j || !Array.isArray(j.records) || PAST) return; if (Array.isArray(j.ways) || Array.isArray(j.cx)) { MERGING = 1; try { wayMerge(j.ways); cxMerge(j.cx); } finally { MERGING = 0; } } PST = j.st && typeof j.st === 'object' ? j.st : {}; put('da.conifers.pst.v1', PST); MERGING = 1; var need; try { need = merge({ records: j.records, gone: j.gone, back: j.back, feat: j.feat }); } finally { MERGING = 0; } if (FC) { if (featOf(FC)) drawFeat(); else closeFeat(); }
    draw(); MAP.dirty = 1; if (CUR && !recOf(CUR)) closeSheet(); if (CUR) drawSheet(); if (need.length) pull(need, '@').then(function () { draw(); MAP.dirty = 1; }); }
  /* a phone whose clock is ahead: once the record has its edits, their times are the record's own, so it never outranks a later edit by someone else */
  function clockSet(j) { var lim = (+j.at || 0) + 300000; if (!+j.at) return; (j.records || []).forEach(function (r) { var m = recOf(r.id); if (m && (m.ed || 0) > lim) m.ed = r.ed || 0; }); [[j.feat, featOf], [j.ways, wayOf], [j.cx, cxOf]].forEach(function (q) { (q[0] || []).forEach(function (r) { var m = r && q[1](r.id); if (m && (m.ed || 0) > lim) m.ed = r.ed || 0; }); }); var g = goneM(), n = 0; Object.keys(g).forEach(function (id) { if (g[id] > lim) { g[id] = +j.at; n++; } }); if (n) put('da.conifers.gone.v2', g); }
  function slimF(f) { if (f.g.length <= 400) return f; var n = f.g.length, keep = {}, i; (f.pi || []).forEach(function (id, k) { if (id) keep[k] = 1; }); keep[0] = keep[n - 1] = 1; var have = Object.keys(keep).length, st = n / Math.max(1, 400 - have); for (i = 0; i < n && have < 400; i += st) { var k = Math.floor(i); if (!keep[k]) { keep[k] = 1; have++; } } var on = function (x, k) { return keep[k]; }, o = Object.assign({}, f, { g: f.g.filter(on) }); if (f.pi) o.pi = f.pi.filter(on); return o; }
  function pinNow() { if (pining || PAST || navigator.onLine === false) return; clearTimeout(pinT); pining = 1; PIND = 0; var mine = REC.filter(inPin), bd = JSON.stringify({ me: ME, key: MW, records: mine, gone: goneM(), ways: WAYS, cx: CX, feat: FEAT.filter(inPinF).map(slimF) });
    fetch('/api/pinetum', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: bd, keepalive: D.visibilityState === 'hidden' && bd.length < 30000 })
      .then(function (r) { if (!r.ok) throw r.status; PETAG = r.headers.get('etag') || ''; return r.json(); }).then(function (j) { if (!PIND) put('da.conifers.pind.v1', 0); clockSet(j); pinTook(j);
        var want = []; REC.filter(inPin).concat(FEAT.filter(inPinF)).forEach(function (o) { (o.ph || []).forEach(function (p) { if (!PKEPT[p.id]) want.push(p.id); }); });
        var left = want.length > 30; return want.slice(0, 30).reduce(function (pr, id) { return pr.then(function () { return one('f', id).then(function (v) { if (!v) { PKEPT[id] = 1; return; } return fetch('/api/pinetum/p-' + id + '.jpg', { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: b64(v.src) }).then(function (r2) { if (r2.ok) PKEPT[id] = 1; else if (r2.status > 499 || r2.status === 429) left = 1; }); }); }); }, Promise.resolve()).then(function () { put('da.conifers.pkept.v1', PKEPT); if (left) { PIND = 1; put('da.conifers.pind.v1', 1); } }); })
      .catch(function () { PIND = 1; put('da.conifers.pind.v1', 1); }).then(function () { pining = 0; }); }
  function pinLook() { if (pining || navigator.onLine === false || D.visibilityState === 'hidden') return;
    fetch('/api/pinetum', { cache: 'no-store', headers: PETAG ? { 'if-none-match': PETAG } : {} }).then(function (r) { if (r.status === 304 || !r.ok) return null; PETAG = r.headers.get('etag') || ''; return r.json(); }).then(pinTook).catch(function () {}); }
  setTimeout(function () { if (PIND && (REC.some(inPin) || WAYS.length || CX.length || FEAT.length)) pinNow(); else pinLook(); }, 1500);
  /* every minute the page is open: what changed here goes; else only a look at whether another phone kept something */
  function look() { if (PIND) pinNow(); else pinLook(); if (!KEY || keeping || navigator.onLine === false || D.visibilityState === 'hidden') return; if (DIRTY) { keepNow(); return; }
    fetch('/api/keep/' + KEY + '/conifers.json', { cache: 'no-store', headers: ETAG ? { 'if-none-match': ETAG } : {} }).then(function (r) { if (r.status === 304 || !r.ok) return null; ETAG = r.headers.get('etag') || ''; return r.json(); }).then(took).catch(function () {}); }
  setInterval(look, 60000); D.addEventListener('visibilitychange', function () { if (D.visibilityState === 'visible') look(); });
  function keyB() { var t = get('da.conifers.keptat.v1', 0); $('#key').textContent = say('KEY') + ' ' + KEY.slice(0, 5) + (t ? ' · ' + say('KEPT') + ' ' + new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : ''); $('#key').hidden = !KEY; }
  /* KEY opens the link for this list (/pinetum#k=…): on another phone it joins it, and from then on both keep to one place */
  var joinU = function () { return location.origin + '/pinetum#k=' + KEY; };
  $('#key').addEventListener('click', function () { var f = $('#kf'); f.hidden = !f.hidden; if (!f.hidden) { var i = $('#ki'); i.value = joinU(); i.select(); } });
  function join(k) { if (!/^[a-z0-9]{26}$/.test(k) || k === KEY) return false; KEY = k; put('da.conifers.key.v1', KEY); KEPT = {}; put('da.conifers.kept.v1', KEPT); ETAG = ''; DIRTY = 1; keepNow(); keyB(); return true; }
  $('#kf').addEventListener('submit', function (e) { e.preventDefault(); var v = $('#ki').value.trim().toLowerCase(), m = /([a-z0-9]{26})\s*$/.exec(v), k = m ? m[1] : ''; if (!k) { $('#ki').value = ''; $('#ki').placeholder = say('KEY') + ' ?'; return; } join(k); this.hidden = true; });
  (function () { var m = /^#k=([a-z0-9]{26})$/.exec(location.hash); if (!m) return; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* file:// */ } join(m[1]); })();
  /* what came in (a file, or what was kept) laid over what is here: the newer of each tree and each thing wins; the photographs it needs, by id */
  function merge(j) { var need = [], gn = goneM(), jg = j.gone && typeof j.gone === 'object' && !Array.isArray(j.gone) ? j.gone : {}; Object.keys(jg).forEach(function (id) { if (+jg[id] > (gn[id] || 0)) gn[id] = +jg[id]; });
    /* put back on the approval page: no longer gone, here or from any older keep */
    var bk = get('da.conifers.back.v1', {}); if (!bk || typeof bk !== 'object' || Array.isArray(bk)) bk = {}; var jb = j.back && typeof j.back === 'object' ? j.back : {}; Object.keys(jb).forEach(function (id) { if (+jb[id] > (bk[id] || 0)) bk[id] = +jb[id]; }); if (Object.keys(jb).length) put('da.conifers.back.v1', bk);
    Object.keys(bk).forEach(function (id) { if (gn[id] && gn[id] <= bk[id]) delete gn[id]; }); put('da.conifers.gone.v2', gn);
    REC = REC.filter(function (r) { return !dead(r, gn); }); FEAT = FEAT.filter(function (f) { return !dead(f, gn); });
    /* the same tree on two phones: the later edit's words, the photographs of both (less those deleted anywhere) */
    var phU = function (a, b) { var seen = {}, out = []; (a || []).concat(b || []).forEach(function (p) { if (p && p.id && !seen[p.id] && !gn[p.id]) { seen[p.id] = 1; out.push(p); } }); return out; };
    REC.concat(FEAT).forEach(function (o) { if (o.ph && o.ph.some(function (p) { return gn[p.id]; })) o.ph = o.ph.filter(function (p) { return !gn[p.id]; }); if (o.ob && o.ob.some(function (p) { return gn[p.id]; })) o.ob = o.ob.filter(function (p) { return !gn[p.id]; }); });
    j.records.forEach(function (r) { if (!r || !r.id || dead(r, gn)) return; var mine = recOf(r.id); if (mine && (mine.ed || 0) >= (r.ed || 0)) { if (r.hx) mine.hx = hxU(mine.hx, r.hx); var uo = phU(mine.ob, r.ob); if (uo.length !== (mine.ob || []).length) mine.ob = uo; var u = phU(mine.ph, r.ph); if (u.length !== (mine.ph || []).length) { (r.ph || []).forEach(function (p) { need.push(p.id); }); mine.ph = u; } return; } r.gx = 0; if (mine) { if (mine.hx) r.hx = hxU(r.hx, mine.hx); r.ph = phU(r.ph, mine.ph); if (r.ob || mine.ob) r.ob = phU(r.ob, mine.ob); } (r.ph || []).forEach(function (p) { need.push(p.id); }); FRM[r.id] = r.ed; if (mine) REC[REC.indexOf(mine)] = r; else REC.push(r); });
    (Array.isArray(j.feat) ? j.feat : []).forEach(function (o) { if (!o || !o.id || !Array.isArray(o.g) || dead(o, gn)) return; var mine = featOf(o.id); if (mine && (mine.ed || 0) >= (o.ed || 0)) { var u = phU(mine.ph, o.ph); if (u.length !== (mine.ph || []).length) { (o.ph || []).forEach(function (p) { need.push(p.id); }); mine.ph = u; } return; } if (mine) o.ph = phU(o.ph, mine.ph); FRM[o.id] = o.ed; (o.ph || []).forEach(function (p) { need.push(p.id); }); if (mine) FEAT[FEAT.indexOf(mine)] = o; else FEAT.push(o); });
    /* each phone's walked line, kept beside this one's; an old keep's single line as one more */
    var ot = get('da.conifers.otrk.v1', {}); if (!ot || typeof ot !== 'object') ot = {}; var tk = j.tracks && typeof j.tracks === 'object' ? j.tracks : {}; Object.keys(tk).forEach(function (k) { if (k !== ME && Array.isArray(tk[k]) && tk[k].length > (ot[k] || []).length) ot[k] = tk[k]; });
    if (Array.isArray(j.track) && j.track.length > (ot.old || []).length && j.track.length !== TRK.length) ot.old = j.track; OTRK = ot; put('da.conifers.otrk.v1', ot);
    var jf = j.found || {}, ju = j.unfound || {}; Object.keys(ju).forEach(function (l) { if (+ju[l] > (UNGOT[l] || 0)) UNGOT[l] = +ju[l]; }); Object.keys(jf).forEach(function (l) { if (+jf[l] > (GOT[l] || 0) && +jf[l] > (UNGOT[l] || 0)) GOT[l] = +jf[l]; });
    Object.keys(GOT).forEach(function (l) { if (UNGOT[l] && GOT[l] <= UNGOT[l]) delete GOT[l]; }); put('da.conifers.unfound.v1', UNGOT); (j.mine || []).forEach(function (m) { if (m && m[0] && !MINE.some(function (x) { return x[0] === m[0]; })) MINE.push(m); });
    var jat = Array.isArray(j.site) ? +j.siteAt || 1 : 0, mat = get('da.conifers.site.v1', null) ? get('da.conifers.siteat.v1', 0) || 1 : 0; if (jat > mat && Array.isArray(j.site) && metres(HOME0, j.site) < 1000) { put('da.conifers.site.v1', j.site); put('da.conifers.siteat.v1', jat); }
    if (Array.isArray(j.notes)) { j.notes.forEach(function (n) { if (n && typeof n.id === 'string' && typeof n.t === 'string' && !NOTES.some(function (x) { return x.id === n.id; })) NOTES.push(n); }); put('da.conifers.notes.v1', NOTES); noteList(); }
    put('da.conifers.v1', GOT); put('da.conifers.mine.v1', MINE); put('da.conifers.feat.v1', FEAT); saveRec(); return need.filter(function (id, i, a) { return a.indexOf(id) === i; }); }
  window.addEventListener('online', function () { keepSoon(); if (PIND) pinSoon(); flush(); });

  /* ───────── FEEDBACK: a line for novel.global, sent from here (kept on the phone until there is signal), read only on the approval page ───────── */
  function noteList() { var l = $('#mil'); if (!l) return; l.innerHTML = ''; NOTES.slice().sort(function (a, b) { return b.at - a.at; }).slice(0, 30).forEach(function (n) { var li = D.createElement('li'), sm = D.createElement('small'); sm.textContent = new Date(n.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + (n.by ? ' · ' + n.by : ''); li.appendChild(sm); li.appendChild(D.createTextNode(n.t)); l.appendChild(li); }); }
  /* a note: to novel.global (NOTES in admin) and, on a KEY, kept with the list so every phone on it, and the KEY link, can read it */
  function sendNote(v) { var q = get('da.conifers.say.v1', []); if (!Array.isArray(q)) q = []; var at = Date.now(), ll = toLL(MAP.x, MAP.y); q.push({ t: v, at: at, w: [ME, $('#mp').hidden ? 'LIST' : VN[MAP.view] || '', $('#mp').hidden ? '' : ll[0].toFixed(5) + ' ' + ll[1].toFixed(5)].filter(Boolean).join(' · ') }); put('da.conifers.say.v1', q);
    NOTES.push({ id: 'n' + uid(), t: v, at: at, ed: at, by: ME, v: [MAP.view, +toLL(MAP.x, MAP.y)[0].toFixed(5), +toLL(MAP.x, MAP.y)[1].toFixed(5)] }); put('da.conifers.notes.v1', NOTES); noteList(); if (KEY) keepSoon(); flush(); }
  (function () { var f = $('#mif'), t = f.querySelector('textarea'), b = f.querySelector('button'); t.addEventListener('input', function () { b.disabled = !t.value.trim(); });
    f.addEventListener('submit', function (e) { e.preventDefault(); var v = t.value.trim().slice(0, 2000); if (!v) return; t.value = ''; sendNote(v); vib(10); b.textContent = say(navigator.onLine === false ? 'KEPT' : 'SENT'); b.disabled = true; var fb = $('#fb'); fb.textContent = say('SENT');
      setTimeout(function () { b.textContent = say('SEND'); b.disabled = !t.value.trim(); }, 2000); setTimeout(function () { fb.textContent = say('FEEDBACK'); }, 2400); }); })();
  function flush() { var q = get('da.conifers.say.v1', []); if (!Array.isArray(q) || !q.length || navigator.onLine === false) return; var x = q[0];
    fetch('/api/notes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ card: 'conifers', t: x.t, w: x.w || '' }) }).then(function (r) { if (r.ok || r.status === 400) { q.shift(); put('da.conifers.say.v1', q); flush(); } }).catch(function () {}); }
  $('#fb').addEventListener('click', function () { sheet(true, 'i'); setTimeout(function () { $('#mif textarea').focus(); }, 60); });
  $('#inp').addEventListener('change', function () { var f = this.files && this.files[0], me = this; if (!f) return;
    f.arrayBuffer().then(function (buf) { var u8 = new Uint8Array(buf); return u8[0] === 0x50 && u8[1] === 0x4B ? unzip(buf) : [{ n: 'conifers.json', d: u8 }]; }).then(function (fs) {
      var by = {}; fs.forEach(function (x) { by[x.n] = x.d; }); var j; try { j = JSON.parse(new TextDecoder().decode(by['conifers.json'])); } catch (e) { return; } if (!j || !Array.isArray(j.records)) return;
      var url = function (d) { var s = '', i; for (i = 0; i < d.length; i += 32768) s += String.fromCharCode.apply(null, d.subarray(i, i + 32768)); return 'data:image/jpeg;base64,' + btoa(s); };
      var thumbOf = function (src) { return new Promise(function (res) { var im = new Image(); im.onload = function () { res(shrink(im, 200, 0.72)); }; im.onerror = function () { res(''); }; im.src = src; }); };
      var jobs = [], photoOf = {}; j.records.concat(Array.isArray(j.feat) ? j.feat : []).forEach(function (r) { (r && r.ph || []).forEach(function (p) { if (p.f && by[p.f]) photoOf[p.id] = by[p.f]; delete p.f; }); });
      merge(j).forEach(function (id) { var d = photoOf[id]; if (d) { var src = url(d); jobs.push(thumbOf(src).then(function (th) { FT[id] = th; return keep('f', { id: id, src: src, th: th, at: Date.now() }); })); } });
      (j.species || []).forEach(function (s) { var d = by[s.f]; if (d && !TH[s.l]) { var src = url(d); jobs.push(thumbOf(src).then(function (th) { speciesThumb(s.l, { src: src, th: th }); })); } });
      if (j.ground && j.ground.length && !get('da.conifers.ground.v1', null)) { MAP.ground = j.ground; } if (j.elev) { var hv = get('da.conifers.elev.v1', {}); Object.keys(j.elev).forEach(function (k) { if (!hv[k]) hv[k] = j.elev[k]; }); put('da.conifers.elev.v1', hv); MAP.elev = hv; MAP.field = null; }
      return Promise.all(jobs); }).then(function () { me.value = ''; draw(); MAP.dirty = 1; }); });

  /* a walk come in by its code (#w=…): kept here, and shown */
  function walkIn() { var m = /^#w=([A-Za-z0-9_-]{8,})$/.exec(location.hash); if (!m) return; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* file:// */ }
    var o; try { o = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))))); } catch (e) { return; } if (!o || !Array.isArray(o.s) || !o.s.length) return;
    var id = 'w' + crc(new TextEncoder().encode(m[1])).toString(36), f = featOf(id); if (!f) { f = { id: id, k: 'walk', n: String(o.n || '').slice(0, 60), note: '', at: Date.now(), ed: Date.now(), ph: [], g: [], pi: [], ss: {} };
      o.s.forEach(function (s, i) { if (!Array.isArray(s) || !isFinite(+s[2]) || !isFinite(+s[3])) return; var sid = id + '.' + i; f.g.push([+s[2], +s[3]]); f.pi.push(sid); f.ss[sid] = [String(s[0] || '').slice(0, 60), String(s[1] || '').slice(0, 20)]; }); if (f.g.length) { FEAT.push(f); put('da.conifers.feat.v1', FEAT); } }
    setTimeout(function () { showMap(true); var b = $('#fll'); b.innerHTML = '<li><button type="button" data-id="' + id + '"></button></li>'; b.querySelector('button').click(); }, 0); }
  walkIn(); window.addEventListener('hashchange', walkIn);
  /* ───────── the hero: the pinetum drawn from its heights, the canopy in the aerial photograph and its paths, its trees as dots and the
     trees the entrance board numbers, in squares to open ───────── */
  var HL0 = ['Wollemia nobilis', 'Pinus pinea', 'Araucaria araucana', 'Pinus coulteri', 'Pinus aristata', 'Sequoia sempervirens', 'Dacrycarpus dacrydioides', 'Pseudotsuga menziesii', 'Agathis australis', 'Sequoiadendron giganteum'], HL = get('da.conifers.top.v1', null), heroT = 0, HF = null; if (!Array.isArray(HL) || !HL.length) HL = HL0.slice();
  function heroSoon() { clearTimeout(heroT); heroT = setTimeout(heroDraw, 150); }
  function heroDraw() { var h = $('#hero'), HC = $('#hc'); if (!h || !HC || h.hidden || !$('#mp').hidden) return; var rc = HC.getBoundingClientRect(); if (!rc.width) return; frame();
    if (MAP.fc[0] === 0 && MAP.fc[1] === 0) { if (!MAP.field) field(); if (MAP.field && !MAP.field.none) HF = MAP.field; }
    var d = Math.min(2, window.devicePixelRatio || 1), W = rc.width, H = rc.height; if (HC.width !== Math.round(W * d)) { HC.width = Math.round(W * d); HC.height = Math.round(H * d); } var g = HC.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
    var ms = here().filter(function (r) { return r.l; }).map(function (r) { return toM(r.lat, r.lon); }), c = [0, 0], S = W / 640;
    if (ms.length > 1) { var xs = ms.map(function (m) { return m[0]; }), ys = ms.map(function (m) { return m[1]; }); c = [(Math.min.apply(0, xs) + Math.max.apply(0, xs)) / 2, (Math.min.apply(0, ys) + Math.max.apply(0, ys)) / 2]; S = Math.max(0.25, Math.min(3, W / (Math.max.apply(0, xs) - Math.min.apply(0, xs) + 90), (H - 150) / (Math.max.apply(0, ys) - Math.min.apply(0, ys) + 60))); }
    var top = Math.max(30, H - 310 + 30), cy = top + (H - 120 - top) / 2, X = function (m) { return (m[0] - c[0]) * S + W / 2; }, Y = function (m) { return (m[1] - c[1]) * S + cy; }, P = function (gg, close) { g.beginPath(); gg.forEach(function (p, i) { var m = toM(p[0], p[1]); g[i ? 'lineTo' : 'moveTo'](X(m), Y(m)); }); if (close) g.closePath(); };
    landBase(g, X, Y, S, W, H, HF); g.lineJoin = 'round'; g.lineCap = 'round';
    if (HF && HF.lines) { g.beginPath(); HF.lines.forEach(function (q) { q.p.forEach(function (m, i) { g[i ? 'lineTo' : 'moveTo'](X(m), Y(m)); }); }); g.strokeStyle = 'rgba(60,52,40,.13)'; g.lineWidth = 0.6; g.stroke(); }
    (MAP.ground || []).forEach(function (e) { var t = e.t, gg = e.g; if (gg.length < 2) return; var closed = gg.length > 2 && gg[0][0] === gg[gg.length - 1][0] && gg[0][1] === gg[gg.length - 1][1];
      if (closed && !(HF && HF.cover) && (t.natural === 'wood' || t.landuse === 'forest')) { P(gg, 1); g.fillStyle = 'rgba(150,176,140,.75)'; g.fill(); }
      else if (t.natural === 'water' && closed) { P(gg, 1); g.fillStyle = '#BCD0CB'; g.fill(); } else if (t.waterway) { P(gg); g.strokeStyle = '#9DB8B1'; g.lineWidth = t.waterway === 'river' ? 4 : 2; g.stroke(); }
      else if (t.highway) { var bg = /^(primary|secondary|tertiary|unclassified|residential|service)$/.test(t.highway); P(gg); g.strokeStyle = 'rgba(20,33,26,.2)'; g.lineWidth = bg ? 6 : 4; g.stroke(); g.strokeStyle = '#FBFCF8'; g.lineWidth = bg ? 4 : 2.4; g.stroke(); } });
    FEAT.forEach(function (f) { if (!f.g || f.g.length < 2) return; if (f.k === 'pond') { P(f.g, 1); g.fillStyle = '#BCD0CB'; g.fill(); } else if (f.k === 'track') { P(f.g); g.strokeStyle = 'rgba(20,33,26,.2)'; g.lineWidth = 4.6; g.stroke(); g.strokeStyle = '#FBFCF8'; g.lineWidth = 3; g.stroke(); } else if (f.k === 'drain') { P(f.g); g.strokeStyle = '#9DB8B1'; g.lineWidth = 2; g.stroke(); } });
    REC.forEach(function (r) { if (r.lat == null || !r.l || !atSite(r.lat, r.lon)) return; var m = toM(r.lat, r.lon); g.beginPath(); g.arc(X(m), Y(m), 3.2, 0, 7); g.fillStyle = FAM[famOf(r.l)]; g.fill(); g.strokeStyle = '#F2F5EE'; g.lineWidth = 1.2; g.stroke(); });
    g.font = '600 10px Plex, ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    HL.forEach(function (l, i) { var r = recsFor(l).filter(function (x) { return x.lat != null && atSite(x.lat, x.lon); })[0]; if (!r) return; var m = toM(r.lat, r.lon), x = X(m), y = Y(m); g.beginPath(); g.arc(x, y, 8, 0, 7); g.fillStyle = GOT[l] ? '#2F4A36' : '#F2F5EE'; g.fill(); g.strokeStyle = '#14211A'; g.lineWidth = 1.4; g.stroke(); g.fillStyle = GOT[l] ? '#EEF1EC' : '#14211A'; g.fillText(String(i + 1), x, y + 0.5); }); }
  /* to a kind's row, once the list stands: at once, since a slow scroll is stopped by the next picture that comes in */
  function toRow(l) { var go = function () { var li = D.querySelector('.tr[data-l="' + l.replace(/"/g, '') + '"]'); if (li) li.scrollIntoView({ block: 'center' }); }; go(); requestAnimationFrame(go); setTimeout(go, 260); }
  function heroPanels() { var p = $('#hp'); if (!p) return; p.innerHTML = HL.filter(function (l) { return ix()[l]; }).map(function (l) { var t = info(l), n = HL.indexOf(l) + 1, rf = REF[l], src = TH[l] || (rf && rf.th) || '';
      return '<button type="button" data-l="' + esc(l) + '"' + (GOT[l] ? ' class="got"' : '') + '><span class="sq">' + (src ? '<img src="' + src + '" alt="">' : '<em style="position:absolute;inset:0;background:' + FAM[famOf(l)] + ';opacity:.55"></em>') + '<i>' + n + '</i></span><b>' + esc(t[1] || l) + '</b></button>'; }).join(''); }
  $('#hp').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var l = b.dataset.l; if (recsFor(l).some(function (r) { return r.lat != null; })) { mapFor(l); return; }
    Q = ''; $('#q').value = ''; OPEN = l; draw(); toRow(l); });
  setTimeout(function () { frame(); terrain(); osm(); heroPanels(); heroSoon(); var miss = HL.filter(function (l) { return !TH[l] && !REF[l]; }); miss.reduce(function (pr, l) { return pr.then(function () { return refOf(l).catch(function () {}); }); }, Promise.resolve()).then(heroPanels); }, 700);
  window.addEventListener('resize', heroSoon);
  /* TOP 10: this phone's own ten to find: the squares over the list, and a small drop-down on the map; a row's grip drags it, EDIT takes one
     away or finds another; kept on this phone */
  var TPE = false;
  function topSave() { put('da.conifers.top.v1', HL); heroPanels(); topDraw(); }
  function topDraw() { var w = $('#tpl'); if (!w || w.hidden) return; var L = HL.filter(function (l) { return ix()[l]; });
    w.innerHTML = '<div class="tph"><b>' + esc(say('TOP 10')) + '</b><button type="button" data-a="edit" aria-pressed="' + TPE + '">' + esc(say(TPE ? 'DONE' : 'EDIT')) + '</button></div><ol>' + L.map(function (l, i) { var t = info(l), rf = REF[l], src = TH[l] || (rf && rf.th) || '', n = recsFor(l).filter(function (r) { return r.lat != null; }).length;
      return '<li data-l="' + esc(l) + '"' + (GOT[l] ? ' class="got"' : '') + '>' + (TPE ? '<button type="button" class="tx" data-x="' + esc(l) + '" aria-label="' + esc(say('DELETE')) + '"></button>' : '<i>' + (i + 1) + '</i>') + '<span class="sq">' + (src ? '<img src="' + src + '" alt="">' : '<em style="background:' + FAM[famOf(l)] + '"></em>') + '</span><span class="tn"><b>' + esc(t[1] || l) + '</b>' + (t[1] ? '<em>' + esc(l) + '</em>' : '') + '</span>' + (TPE ? '<span class="gr" aria-label="Move"></span>' : n ? '<em class="tc">' + n + '</em>' : '<em class="tc"></em>') + '</li>'; }).join('') + '</ol>' +
      (TPE && L.length < 10 ? '<input class="tpq" type="search" placeholder="' + esc(say('FIND')) + '" autocomplete="off" aria-label="Find"><div class="tps"></div>' : ''); }
  function topOpen(on) { var w = $('#tpl'), b = $('#tpb'); if (on == null) on = w.hidden; if (!on) TPE = false; w.hidden = !on; b.setAttribute('aria-expanded', String(on)); if (on) { sheet(false); peek(null); topDraw(); } vib(4); }
  $('#tpb').addEventListener('click', function () { topOpen(); });
  $('#tpl').addEventListener('click', function (e) { var b = e.target.closest('button, li'); if (!b) return;
    if (b.dataset.a === 'edit') { TPE = !TPE; topDraw(); vib(4); return; }
    if (b.dataset.x) { HL = HL.filter(function (l) { return l !== b.dataset.x; }); vib(6); topSave(); return; }
    if (b.dataset.add) { if (HL.indexOf(b.dataset.add) < 0 && HL.length < 10) HL.push(b.dataset.add); vib(6); topSave(); var q = $('#tpl .tpq'); if (q) q.focus(); return; }
    if (b.tagName === 'LI' && !TPE) { var l = b.dataset.l; topOpen(false); if (recsFor(l).some(function (r) { return r.lat != null; })) { mapFor(l); return; } showMap(false); Q = ''; $('#q').value = ''; OPEN = l; draw(); toRow(l); } });
  $('#tpl').addEventListener('input', function (e) { if (!e.target.classList.contains('tpq')) return; var q = norm(e.target.value), out = $('#tpl .tps'); if (q.length < 2) { out.innerHTML = ''; return; } out.innerHTML = pick(all(), q).filter(function (t) { return HL.indexOf(t[0]) < 0; }).slice(0, 5).map(function (t) { return '<button type="button" data-add="' + esc(t[0]) + '"><b>' + esc(t[1] || t[0]) + '</b><i>' + esc(t[1] ? t[0] : '') + '</i></button>'; }).join(''); });
  (function () { var w = $('#tpl'), g = null; w.addEventListener('pointerdown', function (e) { var gr = e.target.closest('.gr'); if (!gr) return; e.preventDefault(); var li = gr.closest('li'), L = [].slice.call(li.parentNode.children); g = { li: li, L: L, i0: L.indexOf(li), to: L.indexOf(li), h: li.offsetHeight, y0: e.clientY }; li.classList.add('lift'); try { gr.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } vib(4); });
    w.addEventListener('pointermove', function (e) { if (!g) return; var dy = e.clientY - g.y0, to = Math.max(0, Math.min(g.L.length - 1, g.i0 + Math.round(dy / g.h))); g.li.style.transform = 'translateY(' + dy + 'px)'; if (to !== g.to) { g.to = to; vib(3); } g.L.forEach(function (o, k) { if (o === g.li) return; var sh = k > g.i0 && k <= to ? -g.h : k < g.i0 && k >= to ? g.h : 0; o.style.transform = sh ? 'translateY(' + sh + 'px)' : ''; }); });
    var end = function () { if (!g) return; var q = g; g = null; var L = HL.filter(function (l) { return ix()[l]; }), it = L.splice(q.i0, 1)[0]; L.splice(q.to, 0, it); HL = L.concat(HL.filter(function (l) { return L.indexOf(l) < 0; })); topSave(); };
    w.addEventListener('pointerup', end); w.addEventListener('pointercancel', end); })();
  /* the count at the top goes to the foot (EXPORT, KEY, FEEDBACK), a long list away */
  $('#n').addEventListener('click', function () { if ($('#mp').hidden) $('.foot').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  /* the phone's own back (Android back, the edge swipe) steps out of a tree, a thing, a list, a mode or the map before it leaves the card */
  (function () { var held = 0, skip = 0;
    var open = function () { return !GD && (!$('#sh').hidden || !$('#fs').hidden || !$('#fl').hidden || $('#mp').hidden || !$('#lg').hidden || !!MAP.mode); };
    var step = function () { if (!$('#sh').hidden) closeSheet(); else if (!$('#fs').hidden) closeFeat(); else if (!$('#fl').hidden) $('#flb').click(); else if (!MAP.mode && !$('#tpl').hidden) topOpen(false); else if (!MAP.mode && !$('#pk').hidden) peek(null); else $('.back').click(); };
    /* a tree's small card and the ten: the phone's back closes them, and the page's own arrow stays as it was */
    var over = function () { return !GD && (!$('#pk').hidden || !$('#tpl').hidden); };
    var ALONE = /^\/pinetum/.test(location.pathname);
    var sync = function () { var o = open(); if (ALONE && $('.back').hidden !== !o) $('.back').hidden = !o; o = o || over(); if (o && !held) { held = 1; try { history.pushState({ cf: 1 }, ''); } catch (e) { held = 0; } } else if (!o && held) { held = 0; skip = 1; history.back(); } };
    window.addEventListener('popstate', function () { if (skip) { skip = 0; return; } if (!held) return; held = 0; if (open() || over()) step(); setTimeout(sync, 0); });
    if (ALONE) $('.back').hidden = true;
    try { new MutationObserver(function () { setTimeout(function () { try { sync(); } catch (e) { /* the page is gone */ } }, 0); }).observe(D.body, { attributes: true, subtree: true, attributeFilter: ['hidden', 'class'] }); } catch (e) { /* the card's own ← still steps back */ } })();
  /* a phone that puts the page away: the walked line and everything else go to their places now */
  D.addEventListener('visibilitychange', function () { if (D.visibilityState === 'hidden') { put('da.conifers.trk.v1', TRK); keepNow(); if (PIND) pinNow(); } });
  draw(); thumbs().then(function () { return refsLoad(); }).then(function () { draw();
    /* photographs no tree holds any more (taken out, or a tree deleted) are let go once the page opens again */
    var held = {}; REC.concat(FEAT).forEach(function (r) { (r.ph || []).forEach(function (p) { held[p.id] = 1; }); }); var gone = []; each('f', function (v) { if (!held[v.id]) gone.push(v.id); }).then(function () { gone.forEach(function (id) { drop('f', id); }); }); });
  /* /pinetum, kept on a phone's home screen, opens on the pinetum itself; ← goes to the list */
  /* ───────── THE GUIDE (/pinetum-guide): the pinetum as one document, drawn from everything kept so far and drawn again whenever any of it
     changes: the map with every tree numbered, each kind, each tree with its photograph and its history, the latest changes, the sources.
     PRINT keeps it on paper ───────── */
  var GD = /^\/pinetum-guide/.test(location.pathname), GDK = '', GDM = { k: '', u: '' };
  var gTrees = function () { return REC.filter(function (r) { return inPin(r) && r.lat != null && PST[r.id] !== 'HIDDEN'; }).sort(function (a, b) { return (a.l || '~').localeCompare(b.l || '~') || String(a.no || '').localeCompare(String(b.no || ''), undefined, { numeric: true }) || (a.at || 0) - (b.at || 0); }); };
  function guideMap(L) { if (!LID || !LID.ok || !LID.ai) return ''; lidM(); if (!LID.gr) return ''; var key = L.map(function (r) { return r.id + r.lat + r.lon; }).join() + '|' + WAYS.length + '|' + CX.length; if (GDM.k === key) return GDM.u;
    var g0 = LID.gr, pts = (LID.em || []).concat(L.map(function (r) { return toM(r.lat, r.lon); })), b = pts.length > 2 ? pts.reduce(function (q, m) { return [Math.min(q[0], m[0]), Math.min(q[1], m[1]), Math.max(q[2], m[0]), Math.max(q[3], m[1])]; }, [1e9, 1e9, -1e9, -1e9]) : [g0[0], g0[1], g0[0] + g0[2], g0[1] + g0[3]];
    b = [Math.max(g0[0], b[0] - 40), Math.max(g0[1], b[1] - 40), Math.min(g0[0] + g0[2], b[2] + 40), Math.min(g0[1] + g0[3], b[3] + 40)];
    var W = 1600, H = Math.round(W * (b[3] - b[1]) / (b[2] - b[0])), c = D.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d'), k = W / (b[2] - b[0]), X = function (m) { return (m[0] - b[0]) * k; }, Y = function (m) { return (m[1] - b[1]) * k; };
    g.fillStyle = '#E8ECE2'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(LID.ai, X([g0[0], 0]), Y([0, g0[1]]), g0[2] * k, g0[3] * k); var sel = MAP.wsel; MAP.wsel = null; paintPaths(g, X, Y, k, 'land'); MAP.wsel = sel;
    var R = Math.max(12, W / 90); g.font = '600 ' + Math.round(R * 1.15) + 'px Plex, ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    L.forEach(function (r, i) { var m = toM(r.lat, r.lon), x = X(m), y = Y(m); g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = FAM[famOf(r.l)] || '#14211A'; g.fill(); g.lineWidth = R / 5; g.strokeStyle = '#F6F7F2'; g.stroke(); g.fillStyle = '#F6F7F2'; g.fillText(String(i + 1), x, y + 1); });
    GDM = { k: key, u: c.toDataURL('image/jpeg', 0.86) }; return GDM.u; }
  function guideDraw() { var w = $('#gd'); if (!w || w.hidden) return; var L = gTrees(), sp = {}, fams = {}, num = {}, now = Date.now();
    L.forEach(function (r, i) { num[r.id] = i + 1; (sp[r.l || '?'] = sp[r.l || '?'] || []).push(r); }); Object.keys(sp).forEach(function (l) { var f = famOf(l) || ''; (fams[f] = fams[f] || []).push(l); });
    var ph = function (r) { var p = r && (r.ph || [])[0]; return p && FT[p.id] ? '<img src="' + FT[p.id] + '" alt="">' : '<i style="background:' + (FAM[famOf(r && r.l)] || '#56655B') + '"></i>'; };
    var km = (wayL().filter(function (x) { return !x.x; }).reduce(function (a, x) { return a + lenOf(x.g); }, 0) / 1000).toFixed(1), gm = guideMap(L);
    var ch = []; L.forEach(function (r) { var t = info(r.l); hxRows(r).rows.forEach(function (x) { if (x.t !== say('RECORD')) ch.push({ at: x.at, n: num[r.id], w: t[1] || r.l || '?', t: x.t }); }); });
    WAYS.forEach(function (o) { (o.hx || []).forEach(function (e) { ch.push({ at: e.at, w: say((o.k || 'path').toUpperCase()), t: Object.keys(e.f || {}).map(function (f) { return f === 'g' ? say('SHAPE') : f === 'x' ? say('DELETE') : f === 'k' ? say(String(e.f.k || 'path').toUpperCase()) + ' → ' + say(String(o.k || '').toUpperCase()) : ''; }).filter(Boolean).join(' · ') }); }); });
    CX.forEach(function (o) { (o.hx || []).forEach(function (e) { ch.push({ at: e.at, w: say('CROWNS'), t: [e.f && 'x' in e.f ? say('DELETE') : '', e.f && ('la' in e.f || 'k' in e.f) ? say('REDO') : ''].filter(Boolean).join(' · ') }); }); });
    ch.sort(function (a, b) { return b.at - a.at; });
    var stats = [[L.length, say('TREES')], [Object.keys(sp).length, say('KINDS')], [LID && LID.ok ? LID.c.filter(function (c) { return !c.x; }).length : '', say('CROWNS')], [km + ' KM', say('PATHS')], [ARC && ARC.ok ? ARC.m.filter(archDone).length + '/' + ARC.m.length : '', say('1994')]].filter(function (q) { return q[0] !== ''; });
    w.innerHTML = '<header class="gdh"><a class="gdb" href="/pinetum" aria-label="Back">←</a><button type="button" class="gdp">' + esc(say('PRINT')) + '</button></header>' +
      '<section class="gdc"><em>' + esc(say('GUIDE')) + ' · ' + esc(day(now)) + '</em><h1>' + esc(say('RAWHITI J. D. (IAN) McKEAN PINETUM')) + '</h1><dl>' + stats.map(function (q) { return '<div><dd>' + esc(String(q[0])) + '</dd><dt>' + esc(q[1]) + '</dt></div>'; }).join('') + '</dl>' +
      (gm ? '<figure class="gdm"><img src="' + gm + '" alt=""></figure>' : '') + (MAP.facts ? '<p class="gdf">' + esc(MAP.facts) + '</p>' : '') + '</section>' +
      (L.length ? '<section class="gds"><h2>' + esc(say('KINDS')) + '</h2>' + Object.keys(fams).sort().map(function (f) { return '<h3><i style="background:' + (FAM[f] || '#56655B') + '"></i>' + esc(f || '?') + '</h3><ul>' + fams[f].sort().map(function (l) { var t = info(l), rs = sp[l]; return '<li>' + ph(rs.filter(function (r) { return (r.ph || []).length; })[0] || rs[0]) + '<span><b>' + esc(t[1] || l) + '</b>' + (t[1] ? '<em>' + esc(l) + '</em>' : '') + '</span><small>' + rs.map(function (r) { return num[r.id]; }).join(' · ') + '</small></li>'; }).join('') + '</ul>'; }).join('') + '</section>' +
      '<section class="gdt"><h2>' + esc(say('TREES')) + '</h2><div class="gdg">' + L.map(function (r) { var t = info(r.l), h = hOf(r); return '<article><figure>' + ph(r) + '<b>' + num[r.id] + '</b></figure><h4>' + esc(t[1] || r.l || '?') + '</h4>' + (t[1] ? '<em>' + esc(r.l) + '</em>' : '') +
        '<p>' + esc([r.no ? say('NO.') + ' ' + r.no : '', h ? Math.round(h) + ' M' : '', r.gi ? r.gi + ' CM' : '', r.st ? say(r.st) : '', r.cd ? say(r.cd) : '', PST[r.id] ? say(PST[r.id]) : ''].filter(Boolean).join(' · ')) + '</p><p>' + esc([say('LAST SEEN') + ' ' + day(seenAt(r)), (r.ob || []).length ? r.ob.length + ' ' + say('SEEN') : '', (r.ph || []).length ? r.ph.length + ' ' + say('PHOTO') : ''].filter(Boolean).join(' · ')) + '</p>' + spark(hxRows(r).hts) + '</article>'; }).join('') + '</div></section>' : '') +
      (ch.length ? '<section class="gdx"><h2>' + esc(say('CHANGES')) + '</h2><ol>' + ch.slice(0, 60).map(function (x) { return '<li><time>' + esc(day(x.at)) + '</time><b>' + (x.n ? x.n + ' · ' : '') + esc(x.w) + '</b><span>' + esc(x.t) + '</span></li>'; }).join('') + '</ol></section>' : '') +
      '<footer class="gdo"><b>' + esc(say('SOURCES')) + '</b>' + SRC.map(function (t) { return '<span>' + esc(say(t)) + '</span>'; }).join('') + '</footer>'; }
  function guideKey() { return [REC.length, REC.reduce(function (a, r) { return Math.max(a, r.ed || 0); }, 0), WAYS.length, WAYS.reduce(function (a, r) { return Math.max(a, r.ed || 0); }, 0), CX.length, LID && LID.ok ? 1 : 0, LID && LID.ai ? 1 : 0, ARC && ARC.ok ? 1 : 0, Object.keys(FT).length, Object.keys(PST).length, MAP.facts || '', Object.keys(SAY).length].join('|'); }
  if (GD) { D.body.classList.add('guide'); $('#gd').hidden = false; lidar(); arch(); setInterval(function () { var k = guideKey(); if (k !== GDK) { GDK = k; guideDraw(); } }, 1500);
    $('#gd').addEventListener('click', function (e) { if (e.target.closest('.gdp')) window.print(); }); }
  else if ($('#mp').hidden) showMap(true);
  D.body.classList.remove('boot');
  setTimeout(function () { flush(); keepSoon(); }, 4000);
  /* the page itself kept for no signal, also for someone who only ever opens the pinetum */
  setTimeout(function () { if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.)/.test(location.hostname))) navigator.serviceWorker.register('/sw.js').catch(function () { /* online only is fine */ }); }, 6000);
  fetch('/api/settings', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { try { SAY = j.say ? JSON.parse(j.say) || {} : {}; } catch (e) { SAY = {}; }
    $('#q').placeholder = say('FIND'); $('#pv [data-a="open"]').textContent = say('OPEN'); $('#add').textContent = say('ADD'); $('#rec').textContent = say('RECORD'); $('#sp').placeholder = say('NAME'); $('#no').placeholder = say('NO.'); $('#nt').placeholder = say('NOTE');
    $('#gpsr').textContent = say('REDO'); $('#gpsm').textContent = say('PLACE'); $('#shx').textContent = say('DONE'); $('#me').textContent = say('ME'); $('#tpb').textContent = say('TOP 10'); $('#fm').textContent = say('FARM'); $('#plh').dataset.w = say('PLACE'); $('#lstb').textContent = say('LIST'); $('#mapb').textContent = say('MAP'); viewB(); $('#pls').textContent = say('SET'); $('#plg').textContent = say('GPS'); $('#off').textContent = say('OFFLINE'); $('#plh').textContent = say('PLACE'); $('#inl').firstChild.nodeValue = say('IMPORT'); $('#fb').textContent = say('FEEDBACK'); $('#mif button').textContent = say('SEND'); $('#mih').textContent = say('FEEDBACK'); $('#mito').textContent = say('TO NOVEL.GLOBAL'); $('#mif textarea').placeholder = say('WHAT TO FIX OR ADD'); $('#adh').textContent = say('ADD'); [].forEach.call(D.querySelectorAll('#om [data-x]'), function (b) { b.textContent = say(b.dataset.x.toUpperCase()); }); keyB(); $('#dwa').title = say('ADD'); $('#mapb').textContent = say('MAP'); draw(); }).catch(function () {});
})();
