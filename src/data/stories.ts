import type { StoryWorld } from '../types/story';

export const STORY_WORLDS: StoryWorld[] = [
  {
    id: 'clockwork-observatory',
    title: 'The Clockwork Observatory',
    author: 'E. Hawthorne',
    genre: 'Clockwork Mystery',
    premise:
      'High above the fog-bound spires of Veridia, the Royal Astrolabe has stopped three minutes before midnight. Recover the missing star-plates before the eclipse closes.',
    startNodeId: 'obs_hall',
    initialInventory: [
      {
        id: 'brass_lantern',
        name: 'Brass Lantern',
        description: 'Shutter-hooded oil lantern tuned for cipher ink.',
        quantity: 1,
        originScene: 'Observatory Threshold',
      },
      {
        id: 'guild_seal',
        name: 'Horologist Guild Seal',
        description: 'Wax-stamped brass pass granting access to restricted wings.',
        quantity: 1,
        originScene: 'Observatory Threshold',
      },
    ],
    initialCharacters: [
      {
        id: 'vance',
        name: 'Archivist Eleanor Vance',
        role: 'Keeper of Star Atlases',
        avatarUrl: '/src/assets/images/avatar_archivist_vance_1798475289555.jpg',
        score: 0,
        statusLabel: 'Neutral',
        latestNote: 'Expects precision and hates disturbed manuscripts.',
      },
      {
        id: 'kestrel',
        name: 'Captain Rowan Kestrel',
        role: 'Mooring Pier Navigator',
        avatarUrl: '/src/assets/images/avatar_captain_kestrel_1798475290910.jpg',
        score: 1,
        statusLabel: 'Cordial',
        latestNote: 'Owes you safe passage from an earlier storm run.',
      },
    ],
    initialCodexEntries: [
      {
        id: 'codex_obs_horologium',
        title: 'Order of the Horologium',
        category: 'faction',
        summary:
          'Scholarly guild of clockmakers and celestial cartographers charged with keeping Veridia’s municipal timepieces synchronized to the Royal Astrolabe.',
      },
      {
        id: 'codex_obs_great_stilling',
        title: 'The Great Stilling of 1894',
        category: 'history',
        summary:
          'An unexplained three-minute cessation of every brass regulator tower across Veridia during the winter solstice, leading to sealed archive protocols.',
      },
      {
        id: 'codex_obs_astrolabe_escapement',
        title: 'Royal Astrolabe Escapement',
        category: 'terminology',
        summary:
          'Counterweighted bronze gear-train suspending the dome aperture ring; missing a single crown gear halts both meridian tracking and vault pressure locks.',
      },
    ],
    tradeOffers: [
      {
        id: 'trade_obs_hall_kestrel_flare',
        npcId: 'kestrel',
        npcName: 'Captain Rowan Kestrel',
        dialogueLine:
          'If you carry the Guild Seal to my rigging crew later, I will swap you my emergency sky-flare once you have earned my full trust.',
        giveItemId: 'guild_seal',
        giveItemName: 'Horologist Guild Seal',
        giveQuantity: 1,
        receiveItem: {
          id: 'copper_flare',
          name: 'Copper Signal Flare',
          description: 'High-altitude magnesium flare visible across the Veridian spires.',
          quantity: 1,
        },
        minTrust: 2,
        trustDeltaOnTrade: 1,
        repeatable: false,
        sceneIds: ['obs_hall', 'obs_pier'],
      },
      {
        id: 'trade_obs_study_vance_key',
        npcId: 'vance',
        npcName: 'Archivist Eleanor Vance',
        dialogueLine:
          'Leave your Guild Seal at my lectern so I can log the dome audit, and take the pneumatic vault key.',
        giveItemId: 'guild_seal',
        giveItemName: 'Horologist Guild Seal',
        giveQuantity: 1,
        receiveItem: {
          id: 'vault_key',
          name: 'Pneumatic Brass Key',
          description: 'Fluted archive key unlocking Station 4 dispatch canisters.',
          quantity: 1,
        },
        minTrust: 1,
        trustDeltaOnTrade: 1,
        repeatable: false,
        sceneIds: ['obs_cipher_study', 'obs_vault'],
      },
    ],
    craftingRecipes: [
      {
        id: 'craft_obs_seal_lantern',
        ingredientIds: ['brass_lantern', 'guild_seal'],
        resultItem: {
          id: 'seal_cipher_transcript',
          name: 'Revealed Seal Inscription',
          description:
            'Heat from the shuttered lantern exposed micro-engraved coordinates inside the guild wax.',
          quantity: 1,
        },
        secretText:
          'Holding the Horologist Guild Seal beneath the Brass Lantern reveals a hidden cipher: "Deliver Crown Gear to Station 4 Private Vault before eclipse."',
        consumeIngredientIds: [],
      },
      {
        id: 'craft_obs_loupe_plate',
        ingredientIds: ['quartz_loupe', 'cipher_plate'],
        resultItem: {
          id: 'solstice_offset_key',
          name: 'Solstice Alignment Key',
          description:
            'Decoded vernal eclipse offset etched along the outer rim of the bronze star-plate.',
          quantity: 1,
        },
        secretText:
          'The Quartz Escapement Loupe reveals a deliberate 3-minute azimuth offset engraved by an insider clockmaker.',
        consumeIngredientIds: [],
      },
      {
        id: 'craft_obs_ledger_manifest',
        ingredientIds: ['encrypted_ledger', 'airship_manifest'],
        resultItem: {
          id: 'smuggler_dossier',
          name: 'Cross-Referenced Smuggler Dossier',
          description:
            'Matched pneumatic tube receipts and harbor rigging logs proving who routed the crown gear.',
          quantity: 1,
        },
        secretText:
          'Comparing the Pneumatic Dispatch Ledger with the Harbor Rigging Manifest exposes an unauthorized midnight transfer to the West Cliff Pier.',
        consumeIngredientIds: [],
      },
    ],
    nodes: {
      obs_hall: {
        id: 'obs_hall',
        chapterNumber: 1,
        title: 'The Stilled Astrolabe',
        location: 'Upper Dome Gallery',
        prose:
          'Rain beads against the arched glass dome while the great brass astrolabe hangs motionless above the gallery floor. Beneath the desk lamp, an inked star-chart lies half-rolled beside a snapped escapement spring.\n\nArchivist Vance watches from the iron catwalk, her spectacles catching the amber glow. Out on the western balcony, Captain Kestrel flashes a muted signal lamp from the stone pier.',
        imageUrl: '/src/assets/images/scene_observatory_hall_1798475289265.jpg',
        imagePrompt:
          'An ancient brass and glass clockwork observatory interior at dusk with precision astrolabe gears, tall arched windows overlooking misty rooftops, warm desk lamp glow contrasting cool twilight blue sky',
        choices: [
          {
            id: 'c_inspect_astrolabe',
            label: 'Examine the snapped escapement and desk chart',
            targetNodeId: 'obs_cipher_study',
            consequenceHint: 'Gains clue · +1 Vance',
            addItems: [
              {
                id: 'cipher_plate',
                name: 'Ciphered Star-Plate',
                description: 'Engraved bronze disc marked with vernal solstice coordinates.',
                quantity: 1,
              },
            ],
            relationshipChanges: [
              {
                characterId: 'vance',
                delta: 1,
                note: 'Impressed that you noticed the tampered gear train first.',
              },
            ],
          },
          {
            id: 'c_descend_vault',
            label: 'Descend into the subterranean Pneumatic Vault',
            targetNodeId: 'obs_vault',
            consequenceHint: 'Uses Lantern · +Ledger',
            requiresItemId: 'brass_lantern',
            addItems: [
              {
                id: 'encrypted_ledger',
                name: 'Pneumatic Dispatch Ledger',
                description: 'Carbon-copied tube receipts showing an unauthorized midnight shipment.',
                quantity: 1,
              },
            ],
            relationshipChanges: [
              {
                characterId: 'vance',
                delta: -1,
                note: 'Suspicious that you entered the sealed stacks unescorted.',
              },
            ],
          },
          {
            id: 'c_meet_kestrel',
            label: 'Cross the misted walkway to Captain Kestrel’s pier',
            targetNodeId: 'obs_pier',
            consequenceHint: 'Shows Guild Seal · +2 Kestrel',
            requiresItemId: 'guild_seal',
            addItems: [
              {
                id: 'airship_manifest',
                name: 'Harbor Rigging Manifest',
                description: 'Signed flight log listing a crate bound for the High Spire.',
                quantity: 1,
              },
            ],
            relationshipChanges: [
              {
                characterId: 'kestrel',
                delta: 2,
                note: 'Welcomes your candor and hands over his private dock log.',
              },
            ],
          },
        ],
        tradeOffers: [
          {
            id: 'trade_obs_hall_vance_loupe',
            npcId: 'vance',
            npcName: 'Archivist Eleanor Vance',
            dialogueLine:
              'My vault lamp is sufficient up here, but I need a clean shutter lantern for the stacks. Take my brass loupe in return.',
            giveItemId: 'brass_lantern',
            giveItemName: 'Brass Lantern',
            giveQuantity: 1,
            receiveItem: {
              id: 'quartz_loupe',
              name: 'Quartz Escapement Loupe',
              description: 'Jeweler’s magnifier tuned for reading hairline gear engravings.',
              quantity: 1,
            },
            trustDeltaOnTrade: 1,
            repeatable: false,
            sceneIds: ['obs_hall'],
          },
        ],
      },
      obs_cipher_study: {
        id: 'obs_cipher_study',
        chapterNumber: 2,
        title: 'The Ciphered Star-Plate',
        location: 'Mezzanine Drafting Desk',
        prose:
          'Sliding your fingers behind the main azimuth ring, you retrieve a warm bronze plate etched with solstice bearings. Archivist Vance steps down to inspect your find, lowering her voice as the pneumatic tubes shudder in the wall.\n\n"Someone tried to calibrate the dome for an eclipse that is not in the public almanac," she murmurs. "The receiving cylinder in the vault will tell us who ordered it."',
        imageUrl: '/src/assets/images/scene_observatory_hall_1798475289265.jpg',
        imagePrompt:
          'Close editorial study of a brass drafting table inside a clockwork observatory with engraved bronze star plates, calipers, and candlelight',
        parentId: 'obs_hall',
        sourceChoiceLabel: 'Examine the snapped escapement and desk chart',
        unlockCodexEntries: [
          {
            id: 'codex_obs_solstice_azimuth',
            title: 'Vernal Solstitial Azimuth',
            category: 'terminology',
            summary:
              'Unpublished angular offset carved into private star-plates allowing an eclipse alignment three minutes before official midnight.',
          },
        ],
        choices: [
          {
            id: 'c_study_to_vault',
            label: 'Bring Vance with you into the Pneumatic Vault',
            targetNodeId: 'obs_vault',
            consequenceHint: '+1 Vance · Vault access',
            addItems: [
              {
                id: 'encrypted_ledger',
                name: 'Pneumatic Dispatch Ledger',
                description: 'Carbon-copied tube receipts showing an unauthorized midnight shipment.',
                quantity: 1,
              },
            ],
            relationshipChanges: [
              {
                characterId: 'vance',
                delta: 1,
                note: 'Appreciates being included in the vault inspection.',
              },
            ],
          },
          {
            id: 'c_study_to_pier',
            label: 'Signal Captain Kestrel to hold the mooring gantry',
            targetNodeId: 'obs_pier',
            consequenceHint: 'Head to the pier',
            relationshipChanges: [
              {
                characterId: 'kestrel',
                delta: 1,
                note: 'Responds briskly to your lantern cadence.',
              },
            ],
          },
        ],
      },
      obs_vault: {
        id: 'obs_vault',
        chapterNumber: 2,
        title: 'The Pneumatic Vault',
        location: 'Sub-Level 03 Stacks',
        prose:
          'A single shaft of moonlight filters through the street grate above, catching drifting dust between oak atlas shelves. Along the east masonry wall, brass pneumatic pipes hum with residual pressure—Station 4: Maps is still warm to the touch.\n\nBy the shuttered beam of your lantern, a carbon-ink dispatch receipt reveals the truth: the missing crown gear was never stolen. It was routed up to the Misted Anchorage under an assumed guild cipher.',
        imageUrl: '/src/assets/images/scene_archive_vault_1798475288555.jpg',
        imagePrompt:
          'Quiet subterranean stone archive vault with oak bookshelves, leather star atlases, and polished brass pneumatic message tubes illuminated by a shaft of cool moonlight',
        parentId: 'obs_hall',
        sourceChoiceLabel: 'Descend into the subterranean Pneumatic Vault',
        unlockCodexEntries: [
          {
            id: 'codex_obs_station_four',
            title: 'Pneumatic Station 4',
            category: 'terminology',
            summary:
              'High-pressure brass dispatch trunk linking the subterranean star-atlas stacks directly to the West Cliff mooring winch house.',
          },
          {
            id: 'codex_obs_cartographers_schism',
            title: 'Cartographer Ledger Scandal',
            category: 'history',
            summary:
              'A series of unsigned midnight canister dispatches diverting precision escapement components away from official guild inventories.',
          },
        ],
        choices: [
          {
            id: 'c_vault_to_pier',
            label: 'Confront the rigging crew at the Misted Anchorage',
            targetNodeId: 'obs_pier',
            consequenceHint: 'Uses Ledger · +1 Kestrel',
            requiresItemId: 'encrypted_ledger',
            relationshipChanges: [
              {
                characterId: 'kestrel',
                delta: 1,
                note: 'Respects hard evidence over rumors.',
              },
            ],
          },
          {
            id: 'c_vault_decode',
            label: 'Cross-reference the receipt with the Ciphered Star-Plate',
            targetNodeId: 'obs_solstice_chamber',
            consequenceHint: 'Requires Star-Plate',
            requiresItemId: 'cipher_plate',
            addItems: [
              {
                id: 'crown_gear',
                name: 'Chronometer Crown Gear',
                description: 'Precision gold-alloy gear that restores the Great Astrolabe.',
                quantity: 1,
              },
            ],
            relationshipChanges: [
              {
                characterId: 'vance',
                delta: 2,
                note: 'Overjoyed to recover the true solstice alignment.',
              },
            ],
          },
        ],
      },
      obs_pier: {
        id: 'obs_pier',
        chapterNumber: 3,
        title: 'The Misted Anchorage',
        location: 'West Cliff Mooring Pier',
        prose:
          'Cold sea mist curls across the stone causeway where steel rigging cables vanish into the dark sky. Brass signal lanterns sway above the winch house as Captain Kestrel checks the tension gauges.\n\n"A courier tried to slip a brass crate aboard the night packet," Kestrel says quietly, leaning against the stone parapet. "If you have proof—or if you trust my winch crew—we can haul it back before the bell strikes twelve."',
        imageUrl: '/src/assets/images/scene_airship_dock_1798475293043.jpg',
        imagePrompt:
          'High-altitude stone mooring pier shrouded in coastal mist, taut steel rigging cables, weathered brass signal lanterns glowing softly in twilight fog',
        parentId: 'obs_hall',
        sourceChoiceLabel: 'Cross the misted walkway to Captain Kestrel’s pier',
        unlockCodexEntries: [
          {
            id: 'codex_obs_rigging_guild',
            title: 'West Cliff Rigging Guild',
            category: 'faction',
            summary:
              'Tight-knit airship mooring crews operating Veridia’s high-altitude storm winches, loyal only to captains who carry hard ledger proof.',
          },
        ],
        choices: [
          {
            id: 'c_pier_trust',
            label: 'Ask Kestrel to drop the crate with his trusted rigging crew',
            targetNodeId: 'obs_solstice_chamber',
            consequenceHint: 'Requires Kestrel trust >= 2',
            requiresCharacterId: 'kestrel',
            minTrust: 2,
            addItems: [
              {
                id: 'crown_gear',
                name: 'Chronometer Crown Gear',
                description: 'Precision gold-alloy gear that restores the Great Astrolabe.',
                quantity: 1,
              },
            ],
            relationshipChanges: [
              {
                characterId: 'kestrel',
                delta: 1,
                note: 'Secured the crate personally without alerting harbor customs.',
              },
            ],
          },
          {
            id: 'c_pier_return_vault',
            label: 'Slip back into the Pneumatic Vault for corroborating records',
            targetNodeId: 'obs_vault',
            consequenceHint: 'Gather ledger proof',
            addItems: [
              {
                id: 'encrypted_ledger',
                name: 'Pneumatic Dispatch Ledger',
                description: 'Carbon-copied tube receipts showing an unauthorized midnight shipment.',
                quantity: 1,
              },
            ],
          },
        ],
        tradeOffers: [
          {
            id: 'trade_obs_pier_kestrel_rigging',
            npcId: 'kestrel',
            npcName: 'Captain Rowan Kestrel',
            dialogueLine:
              'Trade me that Pneumatic Dispatch Ledger so I can clear my crew with the harbor master, and I will give you my storm-hook.',
            giveItemId: 'encrypted_ledger',
            giveItemName: 'Pneumatic Dispatch Ledger',
            giveQuantity: 1,
            receiveItem: {
              id: 'storm_grapnel',
              name: 'Counterweighted Storm Hook',
              description: 'Collapsible steel grapnel designed for mooring gantries.',
              quantity: 1,
            },
            trustDeltaOnTrade: 1,
            repeatable: false,
            sceneIds: ['obs_pier'],
          },
        ],
      },
      obs_solstice_chamber: {
        id: 'obs_solstice_chamber',
        chapterNumber: 4,
        title: 'Alignment Before Midnight',
        location: 'Astrolabe Crown Belfry',
        prose:
          'With the Chronometer Crown Gear seated cleanly into the main arbor, the observatory shudders back to life. Brass rings rotate in silent, oiled harmony, aligning the ceiling aperture with a crisp slice of clearing winter sky.\n\nBoth Vance and Kestrel stand beside the drafting rail as a hidden compartment beneath the astrolabe clicks open, revealing a sealed meridian chart pointing beyond Veridia. From here, you can improvise your own continuation below.',
        imageUrl: '/src/assets/images/scene_observatory_hall_1798475289265.jpg',
        imagePrompt:
          'Grand clockwork observatory dome illuminated by moonlight and golden gears spinning smoothly in alignment, triumphant atmospheric book illustration',
        parentId: 'obs_pier',
        sourceChoiceLabel: 'Restore the Chronometer Crown Gear',
        choices: [
          {
            id: 'c_branch_expedition',
            label: 'Chart an airship expedition to the coordinates on the meridian map',
            targetNodeId: null,
            consequenceHint: 'Fast AI continuation',
          },
          {
            id: 'c_branch_inquiry',
            label: 'Interrogate the unknown guild benefactor named in the chart',
            targetNodeId: null,
            consequenceHint: 'Fast AI continuation',
          },
        ],
      },
    },
  },
  {
    id: 'meridian-nine',
    title: 'Signal at Meridian Nine',
    author: 'C. Lindqvist',
    genre: 'Abyssal Sci-Fi',
    premise:
      'Three kilometers beneath the North Atlantic shelf, Station Meridian Nine receives a structured harmonic pulse from an uncharted trench vent.',
    startNodeId: 'mer_deck',
    initialInventory: [
      {
        id: 'acoustic_beacon',
        name: 'Acoustic Calibration Beacon',
        description: 'Portable sonar transceiver tuned to 42 Hz deep-trench harmonics.',
        quantity: 1,
        originScene: 'Observation Deck',
      },
      {
        id: 'override_keycard',
        name: 'Bulkhead Override Card',
        description: 'Level-3 titanium keycard for emergency moonpool lockouts.',
        quantity: 1,
        originScene: 'Observation Deck',
      },
    ],
    initialCharacters: [
      {
        id: 'sora',
        name: 'Dr. Sora Lindqvist',
        role: 'Chief Oceanographer',
        score: 0,
        statusLabel: 'Neutral',
        latestNote: 'Focused entirely on preserving the raw acoustic telemetry.',
      },
      {
        id: 'marcus',
        name: 'Marcus Bell',
        role: 'Submersible Lead',
        score: 1,
        statusLabel: 'Cordial',
        latestNote: 'Ready to prep the bathysphere on your call.',
      },
    ],
    initialCodexEntries: [
      {
        id: 'codex_mer_consortium',
        title: 'Meridian Deep-Shelf Consortium',
        category: 'faction',
        summary:
          'Joint oceanographic syndicate funding Station Meridian Nine to chart geothermal vents three kilometers beneath the North Atlantic.',
      },
      {
        id: 'codex_mer_first_anomaly',
        title: 'First 42 Hz Harmonic Anomaly',
        category: 'history',
        summary:
          'A structured three-beat acoustic echo recorded six months prior to launch, dismissed by surface auditors as thermal vent resonance.',
      },
      {
        id: 'codex_mer_phase_echo',
        title: 'Predictive Phase Echo',
        category: 'terminology',
        summary:
          'Anomalous sonar reflection returning forty seconds ahead of the station’s own calibration transmission cadence.',
      },
    ],
    craftingRecipes: [
      {
        id: 'craft_mer_beacon_keycard',
        ingredientIds: ['acoustic_beacon', 'override_keycard'],
        resultItem: {
          id: 'harmonic_passkey',
          name: 'Tuned Harmonic Passkey',
          description:
            'Magnetic lockout strip synced to the 42 Hz trench echo, unlocking blackbox telemetry.',
          quantity: 1,
        },
        secretText:
          'Resonating the Bulkhead Override Card against the Acoustic Beacon unlocks a buried blackbox timestamp proving the signal predates Station Meridian Nine.',
        consumeIngredientIds: [],
      },
      {
        id: 'craft_mer_map_hydrophone',
        ingredientIds: ['trench_map', 'trench_hydrophone'],
        resultItem: {
          id: 'vent_triangulation',
          name: 'Vent 4 Acoustic Lock',
          description:
            'Calibrated bathymetric coordinates pinpointing the crystalline chamber floor.',
          quantity: 1,
        },
        secretText:
          'Overlaying the Deep-Trench Hydrophone readings onto the Trench Map pinpoints an artificial cavity beneath Vent 4.',
        consumeIngredientIds: [],
      },
    ],
    nodes: {
      mer_deck: {
        id: 'mer_deck',
        chapterNumber: 1,
        title: 'The Hadal Observation Deck',
        location: 'Deck B · Viewport Ring',
        prose:
          'Curved forty-centimeter acrylic panes hold back the crushing dark while ribbons of bioluminescent plankton drift past the floodlights. At the steel console, the spectrogram locks onto a rhythmic three-beat pulse rising from the trench floor.\n\nDr. Lindqvist taps the glass readout without looking away. "It is repeating our own beacon cadence—only forty seconds ahead of when we transmitted it."',
        imageUrl: '/src/assets/images/scene_meridian_station_1798475290485.jpg',
        imagePrompt:
          'Minimalist deep-sea research observation deck with thick curved glass windows overlooking dark abyssal ocean water and subtle bioluminescent currents, brushed steel console tables',
        choices: [
          {
            id: 'm_tune_beacon',
            label: 'Sync the Acoustic Beacon to trace the echo delay',
            targetNodeId: 'mer_moonpool',
            consequenceHint: 'Gains Trench Map · +2 Sora',
            requiresItemId: 'acoustic_beacon',
            addItems: [
              {
                id: 'trench_map',
                name: 'Phase-Shifted Trench Map',
                description: 'Bathymetric overlay pinpointing a crystalline fissure below Vent 4.',
                quantity: 1,
              },
            ],
            relationshipChanges: [
              {
                characterId: 'sora',
                delta: 2,
                note: 'Thrilled by the clean triangulation data.',
              },
            ],
          },
          {
            id: 'm_prep_sub',
            label: 'Head to the Moonpool Bay with Marcus using your Override Card',
            targetNodeId: 'mer_moonpool',
            consequenceHint: 'Uses Keycard · +2 Marcus',
            requiresItemId: 'override_keycard',
            relationshipChanges: [
              {
                characterId: 'marcus',
                delta: 2,
                note: 'Appreciates decisive action before the storm front hits the surface rig.',
              },
            ],
          },
        ],
        tradeOffers: [
          {
            id: 'trade_mer_deck_sora_hydrophone',
            npcId: 'sora',
            npcName: 'Dr. Sora Lindqvist',
            dialogueLine:
              'If you lend me your Bulkhead Override Card for the data locker, you can take my spare deep-trench hydrophone.',
            giveItemId: 'override_keycard',
            giveItemName: 'Bulkhead Override Card',
            giveQuantity: 1,
            receiveItem: {
              id: 'trench_hydrophone',
              name: 'Deep-Trench Hydrophone',
              description: 'High-sensitivity pickup for decoding harmonic echoes at 4,000 meters.',
              quantity: 1,
            },
            trustDeltaOnTrade: 1,
            repeatable: false,
            sceneIds: ['mer_deck'],
          },
        ],
      },
      mer_moonpool: {
        id: 'mer_moonpool',
        chapterNumber: 2,
        title: 'Moonpool Bay Three',
        location: 'Pressurized Hangar',
        prose:
          'Water laps rhythmically inside the circular launch well as overhead cranes hum into position above the yellow hull of Bathysphere Four. Condensation streaks the bulkhead gauges while Marcus runs the final ballast check.\n\nBelow the hull, the trench glow intensifies—no longer faint plankton, but steady amber geometry pulsing through the silt.',
        imageUrl: '/src/assets/images/scene_meridian_station_1798475290485.jpg',
        imagePrompt:
          'Pressurized deep-sea moonpool hangar with yellow research submersible suspended over dark glowing water, industrial steel catwalks and crisp rim lighting',
        parentId: 'mer_deck',
        sourceChoiceLabel: 'Descend to Moonpool Bay',
        unlockCodexEntries: [
          {
            id: 'codex_mer_bathysphere_four',
            title: 'Bathysphere Four Pressure Lock',
            category: 'terminology',
            summary:
              'Titanium-hull research submersible engineered for 4,000-meter trench dives, stabilized by dual acoustic ballast thrusters.',
          },
        ],
        choices: [
          {
            id: 'm_launch_solo',
            label: 'Pilot Bathysphere Four down into Vent 4 immediately',
            targetNodeId: null,
            consequenceHint: 'Fast AI continuation',
          },
          {
            id: 'm_broadcast_reply',
            label: 'Transmit a mathematical prime sequence through the moonpool hydrophone',
            targetNodeId: null,
            consequenceHint: 'Fast AI continuation',
          },
        ],
        tradeOffers: [
          {
            id: 'trade_mer_moonpool_marcus_cell',
            npcId: 'marcus',
            npcName: 'Marcus Bell',
            dialogueLine:
              'Hand me that Acoustic Calibration Beacon for the bathysphere hull mount and I will swap you an emergency thermal cell.',
            giveItemId: 'acoustic_beacon',
            giveItemName: 'Acoustic Calibration Beacon',
            giveQuantity: 1,
            receiveItem: {
              id: 'thermal_cell',
              name: 'Pressurized Thermal Cell',
              description: 'Backup lithium-salt power core rated for abyssal crushing depth.',
              quantity: 1,
            },
            minTrust: 1,
            trustDeltaOnTrade: 1,
            repeatable: false,
            sceneIds: ['mer_moonpool'],
          },
        ],
      },
    },
  },
];
