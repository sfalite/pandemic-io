// Selected media references extracted from the classic JSON. Local paths are preferred; source URLs are fallbacks.
export const CLASSIC_MEDIA = {
  "mapTilesheet": {
    "localPath": "../assets/classic/media/pandemic-tilesheet.png",
    "sourceUrl": "https://cache.modd.io/asset/spriteImage/1774230968119_tilesheetnew_(1).png"
  },
  "sprites": {
    "player": {
      "localPath": "../assets/classic/media/player.png",
      "sourceUrl": "https://cache.modd.io/asset/spriteImage/1588721396532_Cop.png"
    },
    "civilian": {
      "localPath": "../assets/classic/media/civilian.png",
      "sourceUrl": "https://cache.modd.io/asset/spriteImage/1588201026472_Human%20Man%20Person.png"
    },
    "ghost": {
      "localPath": "../assets/classic/media/ghost.png",
      "sourceUrl": "https://cache.modd.io/asset/spriteImage/1773619445096_ghost_human.png"
    },
    "wall": {
      "localPath": "../assets/classic/media/wall.png",
      "sourceUrl": "https://cache.modd.io/asset/spriteImage/1588715446751_Metal_Box_Crate_Wall.png"
    },
    "bouncy-wall": {
      "localPath": "../assets/classic/media/bouncy-wall.png",
      "sourceUrl": "https://cache.modd.io/asset/spriteImage/1774116679524_pink_box.png"
    },
    "bed": {
      "localPath": "../assets/classic/media/bed.png",
      "sourceUrl": "https://cache.modd.io/asset/spriteImage/1593722553942_1.png"
    },
    "small-box": {
      "localPath": "../assets/classic/media/small-box.png",
      "sourceUrl": "https://cache.modd.io/asset/spriteImage/1593646496078_1.png"
    },
    "green-bed": {
      "localPath": "../assets/classic/media/green-bed.png",
      "sourceUrl": "https://cache.modd.io/asset/spriteImage/1597257830905_12414124.png"
    }
  },
  "music": {
    "localPath": "../assets/classic/media/background-music.mp3",
    "sourceUrl": "https://cache.modd.io/asset/sound/1773614887622_Outbreak1.mp3",
    "volume": 0.55
  },
  "sounds": {
    "cough": {
      "localPath": "../assets/classic/media/cough.mp3",
      "sourceUrl": "https://cache.modd.io/asset/sound/1773600703925_man_cough.mp3",
      "volume": 0.42
    },
    "sneeze": {
      "localPath": "../assets/classic/media/sneeze.mp3",
      "sourceUrl": "https://cache.modd.io/asset/sound/1773888391714_dragon-studio-sneeze-390286.mp3",
      "volume": 0.42
    },
    "vomit": {
      "localPath": "../assets/classic/media/vomit.mp3",
      "sourceUrl": "https://cache.modd.io/asset/sound/1773888409394_soundreality-vomit-150122.mp3",
      "volume": 0.42
    }
  }
} as const;
