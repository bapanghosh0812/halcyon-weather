// Written by scripts/build-sky.py. Do not edit by hand.

/**
 * Each photograph of the sky: the darkest light behind the words of Today (0 to 1), the brightest behind the number and
 * behind the sentence below it, on phones and on computers; its largest wide size, and its colours at the top, in the middle and at the horizon.
 */
export const PLATES = {
  'clear-dawn': { hash: 'd09d1e', tall: [0.152, 0.294, 0.467], wide: [0.101, 0.155, 0.206], widest: 2560, tone: ['#6d7694', '#b3a5a3', '#6e696f'] },
  'clear-rise': { hash: '765f65', tall: [0.194, 0.339, 0.48], wide: [0.131, 0.183, 0.239], widest: 2560, tone: ['#77859f', '#bea89a', '#7f7373'] },
  'clear-morning': { hash: 'da15be', tall: [0.096, 0.204, 0.308], wide: [0.091, 0.161, 0.2], widest: 2560, tone: ['#48678d', '#7391ae', '#a7aeaa'] },
  'clear-noon': { hash: '4a9805', tall: [0.073, 0.157, 0.246], wide: [0.068, 0.113, 0.144], widest: 2560, tone: ['#426085', '#5e80a0', '#9da8a7'] },
  'clear-afternoon': { hash: 'ee1235', tall: [0.104, 0.189, 0.294], wide: [0.106, 0.146, 0.182], widest: 2560, tone: ['#446a91', '#678cab', '#a3afb4'] },
  'clear-gold': { hash: '115fe7', tall: [0.127, 0.24, 0.359], wide: [0.092, 0.136, 0.178], widest: 2560, tone: ['#52738c', '#8ea0ac', '#9f9796'] },
  'clear-set': { hash: 'f98c5b', tall: [0.125, 0.238, 0.376], wide: [0.09, 0.134, 0.182], widest: 2560, tone: ['#546a93', '#a6a2a6', '#8a807b'] },
  'clear-dusk': { hash: '67af79', tall: [0.207, 0.334, 0.392], wide: [0.114, 0.179, 0.224], widest: 2560, tone: ['#8b8299', '#ab8585', '#5b5557'] },
  'clear-night': { hash: 'cb0940', tall: [0.012, 0.014, 0.018], wide: [0.012, 0.017, 0.022], widest: 2560, tone: ['#0b1d3d', '#112549', '#2d3850'] },
  'few-dawn': { hash: 'f0e293', tall: [0.127, 0.296, 0.437], wide: [0.131, 0.26, 0.289], widest: 2560, tone: ['#5f6e89', '#9ea1a7', '#86817d'] },
  'few-morning': { hash: 'a58b88', tall: [0.106, 0.255, 0.609], wide: [0.079, 0.174, 0.384], widest: 2560, tone: ['#687d95', '#a6adb6', '#94999b'] },
  'few-noon': { hash: '466247', tall: [0.107, 0.521, 0.812], wide: [0.082, 0.621, 0.616], widest: 3840, tone: ['#607593', '#7487a0', '#8b9497'] },
  'few-afternoon': { hash: 'e91662', tall: [0.075, 0.583, 0.421], wide: [0.063, 0.429, 0.348], widest: 3840, tone: ['#9e9da0', '#62758c', '#888c8e'] },
  'few-gold': { hash: '757c05', tall: [0.103, 0.651, 0.892], wide: [0.091, 0.322, 0.278], widest: 3840, tone: ['#5e6b7d', '#a0a8ad', '#9c7f6f'] },
  'few-dusk': { hash: '410180', tall: [0.104, 0.637, 0.684], wide: [0.148, 0.234, 0.286], widest: 2560, tone: ['#aeb6d2', '#4c5976', '#626168'] },
  'few-night': { hash: '5a48bd', tall: [0.013, 0.052, 0.092], wide: [0.011, 0.062, 0.061], widest: 3840, tone: ['#1d263e', '#222c45', '#273147'] },
  'broken-dawn': { hash: 'a34ca4', tall: [0.217, 0.703, 0.645], wide: [0.22, 0.601, 0.537], widest: 2560, tone: ['#acaebe', '#868999', '#5c616a'] },
  'broken-day': { hash: 'c15769', tall: [0.077, 0.158, 0.356], wide: [0.089, 0.329, 0.402], widest: 3840, tone: ['#4f5974', '#9299aa', '#a9c0d3'] },
  'broken-late': { hash: '336ebb', tall: [0.186, 0.715, 0.801], wide: [0.186, 0.737, 0.818], widest: 2560, tone: ['#7c8da5', '#97a0ad', '#8e9399'] },
  'broken-gold': { hash: '1187a8', tall: [0.219, 0.773, 0.717], wide: [0.168, 0.6, 0.616], widest: 2560, tone: ['#c6bec5', '#8f97a7', '#5b626d'] },
  'broken-dusk': { hash: 'bb3f25', tall: [0.08, 0.195, 0.206], wide: [0.085, 0.168, 0.174], widest: 2560, tone: ['#646176', '#716068', '#7d736d'] },
  'broken-night': { hash: 'cb90da', tall: [0.013, 0.034, 0.037], wide: [0.01, 0.028, 0.029], widest: 2560, tone: ['#1e273b', '#20293e', '#273044'] },
  'overcast-day': { hash: 'a72ef3', tall: [0.413, 0.768, 0.555], wide: [0.327, 0.622, 0.575], widest: 2560, tone: ['#dadce0', '#b3b4bc', '#929296'] },
  'overcast-low': { hash: 'a9822a', tall: [0.183, 0.291, 0.376], wide: [0.147, 0.223, 0.236], widest: 2560, tone: ['#7a808e', '#848186', '#605f60'] },
  'overcast-night': { hash: '097954', tall: [0.019, 0.051, 0.027], wide: [0.014, 0.033, 0.028], widest: 2560, tone: ['#303a52', '#20283c', '#171d2e'] },
  'rain-day': { hash: '672c3b', tall: [0.217, 0.545, 0.39], wide: [0.146, 0.368, 0.274], widest: 2560, tone: ['#aeb4bf', '#81858f', '#54565b'] },
  'storm-day': { hash: '4d9b1f', tall: [0.093, 0.698, 0.435], wide: [0.08, 0.451, 0.333], widest: 3840, tone: ['#bfc3ca', '#54585d', '#494b4f'] },
  'storm-night': { hash: 'c2ab61', tall: [0.019, 0.16, 0.087], wide: [0.016, 0.09, 0.066], widest: 3840, tone: ['#505f7f', '#1e2638', '#192030'] },
  'fog-day': { hash: 'ed5346', tall: [0.572, 0.669, 0.649], wide: [0.509, 0.703, 0.644], widest: 2560, tone: ['#d0d3d5', '#c6c7c8', '#a1a1a1'] },
  'fog-low': { hash: 'b794f5', tall: [0.256, 0.541, 0.68], wide: [0.223, 0.431, 0.51], widest: 2560, tone: ['#a9afb9', '#cacbcd', '#b7b6b5'] },
  'fog-night': { hash: '142a8e', tall: [0.031, 0.04, 0.037], wide: [0.025, 0.043, 0.037], widest: 2560, tone: ['#2c364d', '#283145', '#1d2335'] },
  'haze-day': { hash: 'e6ddcb', tall: [0.27, 0.49, 0.622], wide: [0.221, 0.362, 0.421], widest: 2560, tone: ['#9aa8b3', '#bac3c7', '#ccc5bb'] },
  'haze-low': { hash: '0638a3', tall: [0.174, 0.344, 0.443], wide: [0.144, 0.269, 0.314], widest: 2560, tone: ['#978d86', '#b3a395', '#9c8c7f'] },
  'snow-day': { hash: '35423e', tall: [0.494, 0.704, 0.663], wide: [0.497, 0.679, 0.678], widest: 2560, tone: ['#d0d1d2', '#bebfbf', '#8d8f92'] },
  'snow-low': { hash: 'c10702', tall: [0.136, 0.311, 0.453], wide: [0.108, 0.229, 0.269], widest: 2560, tone: ['#868890', '#959598', '#868282'] },
  'snow-night': { hash: 'd57da7', tall: [0.031, 0.052, 0.047], wide: [0.031, 0.048, 0.048], widest: 2560, tone: ['#313b52', '#2a3347', '#1b2234'] },
} as const;

export type PlateId = keyof typeof PLATES;
