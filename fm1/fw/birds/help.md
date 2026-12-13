# BIG SCREEN BIRDS OF THE WORLD

**27 of the world's most beautiful bird songs on the M-VAVE FM-1, ranked from the most exotic, one on each key**, with
what a birdwatcher wants to know: a picture, the names in English, Spanish and Latin, where it lives, its habitat, how to
find it, how rare it is (the IUCN Red List, and in plain words), and its stories.

**Get it:** the `.fwsc` in the [latest release](https://github.com/pfkellogg/fm1-birds/releases/latest), installed with
M-Flasher or from [The Firmware Hub](https://thefirmwarehub.com). More on [aikellogg.com/birds](https://aikellogg.com/birds/)
and in the video [youtu.be/bZs1iWKyf0Q](https://youtu.be/bZs1iWKyf0Q). Custom firmware is at your own risk; you can always
go back to the FM-1's own firmware.

![The FM-1's screen](docs/img/screen-playing.png)

## Play it

| Control | What it does |
|---|---|
| Keys | The birds, #1 (lowest key) to #27: see it, hear its song |
| OCT- / OCT+ | The bird before / after, and its song (after #27: YOUR BIRD) |
| PRESETS | Look through the birds without a sound |
| SELECT | The bird's notes, page by page: why it ranks here, where, habitat, how to find it, how rare, facts, its names (they also turn by themselves) |
| ALGORITHM | Where you are: close up, forest, rainforest, valley (an echo), lake at night |
| KNOB 1 | Speed ×1, ×½, ×¼, **at the same pitch**: hear every note |
| KNOB 2 | One or two octaves down: hear the highest notes |
| KNOB 3 / KNOB 4 | How much of the place / tone (pure, as traced, bright) |
| FX | Loop |
| REC | The song again |
| PLAY | Dawn chorus: birds sing all around you, the screen following each singer |
| GLO | Who is singing? A bird sings, its picture hidden: press its key (three tries) |
| SEL | SOUND: SYNTH (the FM-1's whistles) or REAL (FM-1 Big Screen plays the recording they were traced from) |
| HOME | The ranking, all 27 |
| SAVE | Keeps the settings |

## How the songs are made

Birdsong is mostly whistles that slide in pitch. `tools/trace.py` follows the strongest whistle in a real recording every
5 ms (and a second one when the bird sings two notes at once, as the wood thrush and the tūī do), drops clicks and
insects, and keeps the clearest few seconds: a pitch and a loudness every 5 ms, a few KB a song. The FM-1 sings it back
as pure tones with a little of their harmonics (`app/birds.c`), so it can slow a song down without changing its pitch.
**SEL** plays the real recording instead (in FM-1 Big Screen), the same stretch, to hear the difference.

**YOUR BIRD:** in FM-1 Big Screen, **Upload bird song…** traces any recording the same way and sends it to the FM-1
(`F0 7D 'F' 'S' 09`: BEGIN, DATA, END with a checksum), which keeps it as a 28th song (up to 6 s; the store's
OBJ_USER). REAL asks the app for `F0 7D 'F' 'S' 08 n F7`.

**The spyglass shows the bird:** in FM-1 Big Screen (Mac and Android), the spyglass shows the bird on show (its photo,
rank and English and Spanish names) instead of the note. The firmware says which bird with `F0 7D 'F' 'S' 0A b F7`
(b 0..26 by rank, 27 YOUR BIRD; never during the quiz, until the bird is found); with an older build the key tapped on
the app's Lights strip stands in. `tools/glass_photos.py [adb devices…]` puts the photos and names.json where the apps
look (the Mac's settings folder; Android/data/com.pfkellogg.fm1mirror/files/birds).

## Building

    python3 tools/fetch.py          # facts, photos, recordings (Wikidata, Wikimedia Commons), with their licences
    python3 tools/alt.py            # second choices (tools/pick.json)
    python3 tools/trace.py          # the songs (per-bird settings: tools/trace.json)
    python3 tools/make_songs.py && python3 tools/build_photos.py && python3 tools/make_info.py
    python3 base/tools/build.py app (--host)
    python3 tools/real_clips.py && python3 tools/render_audio.py && python3 tools/make_page.py   # REAL clips, the page

## The birds, and credits

| # | Bird | How rare | Photo | Song traced from |
|---|---|---|---|---|
| 1 | **Musician Wren** · Cucarachero músico (Uirapurú) · *Cyphorhinus arada* | Least Concern; Uncommon; hard to see, easy to hear | [Hector Bottai](https://commons.wikimedia.org/wiki/File%3ACyphorhinus_arada_arada_-_Musician_wren%2C_Pte._Figueiredo%2C_Amazonas%2C_Brazil.jpg), CC BY-SA 4.0 | [Niels Krabbe](https://commons.wikimedia.org/wiki/File%3ACyphorhinus_arada_-_Musician_Wren_XC242525.mp3), CC BY-SA 4.0 |
| 2 | **Superb Lyrebird** · Ave lira soberbia · *Menura novaehollandiae* | Least Concern; Fairly common in its forests; shy | [Rexness](https://commons.wikimedia.org/wiki/File%3AThe_elusive_Superb_Lyrebird_-_009_Male_singing_%2825937888425%29.jpg), CC BY 2.0 | [James Ray](https://commons.wikimedia.org/wiki/File%3AMenura_novaehollandiae_-_Superb_Lyrebird_XC442961.mp3), CC BY-SA 4.0 |
| 3 | **North Island Kokako** · Kokako de la Isla Norte · *Callaeas wilsoni* | Least Concern; Rare: about 2,000 pairs, recovering | [doug mak from San Francisco](https://commons.wikimedia.org/wiki/File%3AK%C5%8Dkako.jpg), CC BY-SA 2.0 | [Unknown author](https://commons.wikimedia.org/wiki/File%3AKokako-song-12.wav), CC BY 4.0 |
| 4 | **Wood Thrush** · Zorzal maculado · *Hylocichla mustelina* | Least Concern; Fairly common; numbers falling | [Hylocichla mustelina.jpg: Steve Maslowski, US Fish and Wildl](https://commons.wikimedia.org/wiki/File%3AHylocichla_mustelina_%28cropped%29.jpg), Public domain | [Tom Austin](https://commons.wikimedia.org/wiki/File%3AHylocichla_mustelina_-_Wood_Thrush_XC311811.mp3), CC BY-SA 4.0 |
| 5 | **Common Nightingale** · Ruiseñor común · *Luscinia megarhynchos* | Least Concern; Common in Europe; hard to see | [Արարատ Թրվանց](https://commons.wikimedia.org/wiki/File%3A%D5%80%D5%A1%D6%80%D5%A1%D5%BE%D5%A1%D5%B5%D5%AB%D5%B6_%D5%BD%D5%B8%D5%AD%D5%A1%D5%AF.jpg), CC BY-SA 4.0 | [Joost van Bruggen](https://commons.wikimedia.org/wiki/File%3ALuscinia_megarhynchos_-_Common_Nightingale_XC431489.mp3), CC BY-SA 4.0 |
| 6 | **Grey Butcherbird** · Verdugo gris · *Cracticus torquatus* | Least Concern; Common | [Tatiana Gerus](https://commons.wikimedia.org/wiki/File%3ACracticus_torquatus_-Brisbane_-garden_fence-8.jpg), CC BY 2.0 | [James Ray](https://commons.wikimedia.org/wiki/File%3ACracticus_torquatus_-_Grey_Butcherbird_XC446857.mp3), CC BY-SA 4.0 |
| 7 | **Three-wattled Bellbird** · Campanero tricarunculado · *Procnias tricarunculatus* | Vulnerable; Rare and declining (Vulnerable) | [Cephas](https://commons.wikimedia.org/wiki/File%3AProcnias_tricarunculatus_Monteverde_03.jpg), CC BY-SA 4.0 | [Babbage](https://commons.wikimedia.org/wiki/File%3AThree-wattled-bellbird.webm), CC BY 4.0 |
| 8 | **Common Potoo** · Nictibio común (bienparado) · *Nyctibius griseus* | Least Concern; Common, but almost invisible by day | [Luizalves1990](https://commons.wikimedia.org/wiki/File%3AParque_Nacional_Guaricana_-_Luiz_Alves_%2801%29.jpg), CC BY-SA 4.0 | [Niels Krabbe](https://commons.wikimedia.org/wiki/File%3ANyctibius_griseus_-_Common_Potoo_XC251264.mp3), CC BY-SA 4.0 |
| 9 | **Great Tinamou** · Tinamú grande (gallineta) · *Tinamus major* | Least Concern; Fairly common; shy | [Patrick Coin (Patrick Coin)](https://commons.wikimedia.org/wiki/File%3ATinamus_majorPCSL00504B.jpg), CC BY-SA 2.5 | [Niels Krabbe](https://commons.wikimedia.org/wiki/File%3ATinamus_major_-_Great_Tinamou_XC251637.mp3), CC BY-SA 3.0 |
| 10 | **Andean Solitaire** · Solitario andino · *Myadestes ralloides* | Least Concern; Fairly common in cloud forest | [thibaudaronson](https://commons.wikimedia.org/wiki/File%3AMyadestes_ralloides_75757649.jpg), CC BY-SA 4.0 | [Niels Krabbe](https://commons.wikimedia.org/wiki/File%3AMyadestes_ralloides_-_Andean_Solitaire_XC242847.mp3), CC BY-SA 4.0 |
| 11 | **Hermit Thrush** · Zorzal ermitaño · *Catharus guttatus* | Least Concern; Common | [Rhododendrites](https://commons.wikimedia.org/wiki/File%3AHermit_thrush_%2810787%29.jpg), CC BY-SA 4.0 | [Leonardo Guzman Hernandez](https://commons.wikimedia.org/wiki/File%3ACatharus_guttatus_-_Hermit_Thrush_XC389885.mp3), CC BY-SA 4.0 |
| 12 | **Tui** · Tui · *Prosthemadera novaeseelandiae* | Least Concern; Common in New Zealand | [Charles J. Sharp](https://commons.wikimedia.org/wiki/File%3ATui_%28Prosthemadera_novaeseelandiae%29_Tiritiri_Matangi.jpg), CC BY-SA 4.0 | [Unknown author](https://commons.wikimedia.org/wiki/File%3ATui-song-42.wav), CC BY 4.0 |
| 13 | **Screaming Piha** · Minero chillón (piha gritona) · *Lipaugus vociferans* | Least Concern; Very common; very hard to see | [Hector Bottai](https://commons.wikimedia.org/wiki/File%3ALipaugus_vociferans_-_Screaming_Piha%3B_Manaus%2C_Amazonas%2C_Brazil.jpg), CC BY-SA 4.0 | [Niels Krabbe](https://commons.wikimedia.org/wiki/File%3ALipaugus_vociferans_-_Screaming_Piha_XC251068.mp3), CC BY-SA 4.0 |
| 14 | **Common Loon** · Colimbo grande · *Gavia immer* | Least Concern; Common on northern lakes | [John Picken from Chicago, USA](https://commons.wikimedia.org/wiki/File%3AGavia_immer_-Minocqua%2C_Wisconsin%2C_USA_-swimming-8.jpg), CC BY 2.0 | [NPS &amp; MSU Acoustic Atlas/Jennifer Jerrett](https://commons.wikimedia.org/wiki/File%3AYellowstone_sound_library_-_Common_Loon_-_001.mp3), Public domain |
| 15 | **Resplendent Quetzal** · Quetzal centroamericano · *Pharomachrus mocinno* | Near Threatened; Uncommon; sought after (Near Threatened) | [Joseph C Boone](https://commons.wikimedia.org/wiki/File%3AResplendent_Quetzal_female.jpg), CC BY-SA 3.0 | [Leander Khil](https://commons.wikimedia.org/wiki/File%3AResplendent_Quetzal_song_%28Pharomachrus_mocinno%29.ogg), CC BY 4.0 |
| 16 | **Swainson's Thrush** · Zorzalito de Swainson · *Catharus ustulatus* | Least Concern; Common migrant | [Cephas](https://commons.wikimedia.org/wiki/File%3ACatharus_ustulatus_Clbrg_01.jpg), CC BY-SA 4.0 | [Doug Hynes](https://commons.wikimedia.org/wiki/File%3ACatharus_ustulatus_-_Swainson%27s_Thrush_XC613535.mp3), CC BY-SA 4.0 |
| 17 | **Australian Magpie** · Verdugo flautista (urraca australiana) · *Gymnorhina tibicen* | Least Concern; Very common | [JJ Harrison (https://www.jjharrison.com.au/)](https://commons.wikimedia.org/wiki/File%3ACracticus_tibicen_hypoleuca_male_domain.jpg), CC BY-SA 3.0 | [James Ray](https://commons.wikimedia.org/wiki/File%3AMystery_mystery_-_Identity_unknown_XC443116.mp3), CC BY-SA 4.0 |
| 18 | **Veery** · Zorzalito rojizo · *Catharus fuscescens* | Least Concern; Fairly common; declining | [lwolfartist](https://commons.wikimedia.org/wiki/File%3AVeery_monticello_park_5.2.21_DSC_4511.jpg), CC BY 2.0 | [Jonathon Jongsma](https://commons.wikimedia.org/wiki/File%3ACatharus_fuscescens_-_Veery_XC78879.mp3), CC BY-SA 3.0 |
| 19 | **Eurasian Skylark** · Alondra común · *Alauda arvensis* | Least Concern; Common, but declining in Europe | [El Golli Mohamed](https://commons.wikimedia.org/wiki/File%3AAlouette_des_champs_Zaghouan001.jpg), CC BY-SA 4.0 | [Marie-Lan Taÿ Pamart](https://commons.wikimedia.org/wiki/File%3AAlauda_arvensis_-_Eurasian_Skylark_XC484052.mp3), CC BY-SA 4.0 |
| 20 | **Song Thrush** · Zorzal común · *Turdus philomelos* | Least Concern; Common | [Charles J. Sharp](https://commons.wikimedia.org/wiki/File%3ASong_thrush_%28Turdus_philomelos_philomelos%29.jpg), CC BY-SA 4.0 | [T](https://commons.wikimedia.org/wiki/File%3ATurdus_philomelos_-_Song_Thrush_XC321571.mp3), CC BY-SA 4.0 |
| 21 | **Common Blackbird** · Mirlo común · *Turdus merula* | Least Concern; Very common | [Hobbyfotowiki](https://commons.wikimedia.org/wiki/File%3AAmselm%C3%A4nnchen_der_Unterart_T._m._azorensis_auf_Terceira.jpg), CC0 | [Benoît Van Hecke](https://commons.wikimedia.org/wiki/File%3ATurdus_merula_-_Common_Blackbird_XC541784.mp3), CC BY-SA 4.0 |
| 22 | **Northern Cardinal** · Cardenal norteño · *Cardinalis cardinalis* | Least Concern; Very common | [patricia pierce](https://commons.wikimedia.org/wiki/File%3ACardinal_couple_-_Feb._2018_%28watermark_removed%29.jpg), CC BY 2.0 | [Jonathon Jongsma](https://commons.wikimedia.org/wiki/File%3ACardinalis_cardinalis_-_Northern_Cardinal_XC175226.mp3), CC BY-SA 4.0 |
| 23 | **Northern Mockingbird** · Sinsonte norteño · *Mimus polyglottos* | Least Concern; Very common | [Rhododendrites](https://commons.wikimedia.org/wiki/File%3AMockingbird_in_Bay_Ridge_%2885082%29.jpg), CC BY-SA 4.0 | [Kevin Lakhani](https://commons.wikimedia.org/wiki/File%3AMimus_Polyglottos_05-10-2013.ogg), CC BY-SA 3.0 |
| 24 | **Western Meadowlark** · Pradero occidental · *Sturnella neglecta* | Least Concern; Common | [Kevin Cole from Pacific Coast, USA (en:User:Kevinlcole)](https://commons.wikimedia.org/wiki/File%3AWestern_Meadowlark.jpg), CC BY 2.0 | [Jonathon Jongsma](https://commons.wikimedia.org/wiki/File%3ASturnella_neglecta_-_Western_Meadowlark_XC104522.mp3), CC BY-SA 3.0 |
| 25 | **European Robin** · Petirrojo europeo · *Erithacus rubecula* | Least Concern; Very common | [Alexis Lours](https://commons.wikimedia.org/wiki/File%3AEuropean_robin_Cr%C3%A9teil_1.jpg), CC BY 4.0 | [Marie-Lan Taÿ Pamart](https://commons.wikimedia.org/wiki/File%3AErithacus_rubecula_-_European_Robin_XC507779.mp3), CC BY-SA 4.0 |
| 26 | **Common Cuckoo** · Cuco común · *Cuculus canorus* | Least Concern; Common in summer; declining | [Åsa Berndtsson](https://commons.wikimedia.org/wiki/File%3AG%C3%B6k_Common_Cuckoo_%2820163865269%29.jpg), CC BY 2.0 | [Alexander Kurthy](https://commons.wikimedia.org/wiki/File%3ACuculus_canorus_-_Common_Cuckoo_XC84060.mp3), CC BY-SA 4.0 |
| 27 | **White-throated Sparrow** · Chingolo gorjiblanco · *Zonotrichia albicollis* | Least Concern; Common | [Cephas](https://commons.wikimedia.org/wiki/File%3AZonotrichia_albicollis_CT1.jpg), CC BY-SA 3.0 | [G. McGrane](https://commons.wikimedia.org/wiki/File%3AWhite-throated_Sparrow.ogg), Public domain |

Photos and recordings: Wikimedia Commons (many recordings from xeno-canto), by the people above, under CC BY, CC BY-SA,
CC0 or public domain. The pictures (`app/photos.c`) and traced songs (`app/songs.c`) made from CC BY-SA works are CC
BY-SA 4.0; the code is MIT. Conservation status: the IUCN Red List, through Wikidata. Built on
[fm1-base](https://github.com/charlesvestal/fm1-base) by Charles Vestal (MPL-2.0). Made by Patrick Kellogg
([aikellogg.com](https://aikellogg.com)).
