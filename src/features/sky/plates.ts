// Written by scripts/build-sky.py. Do not edit by hand.

/**
 * Each photograph of the sky: the darkest and brightest light behind the words of Today (0 to 1) on phones and on
 * computers, its largest wide size, and its colours at the top, in the middle and at the horizon.
 */
export const PLATES = {
  'clear-dawn': { hash: '671e7a', tall: [0.131, 0.391], wide: [0.103, 0.257], widest: 2560, tone: ['#626c8b', '#a6a3b0', '#797177'] },
  'clear-rise': { hash: '32e43b', tall: [0.169, 0.438], wide: [0.134, 0.291], widest: 2560, tone: ['#6c7c99', '#aeabaf', '#8f7976'] },
  'clear-morning': { hash: 'da15be', tall: [0.098, 0.3], wide: [0.094, 0.241], widest: 2560, tone: ['#48678d', '#7391ae', '#a7aeaa'] },
  'clear-noon': { hash: '4a9805', tall: [0.076, 0.234], wide: [0.073, 0.191], widest: 2560, tone: ['#426085', '#5e80a0', '#9da8a7'] },
  'clear-afternoon': { hash: 'ee1235', tall: [0.107, 0.277], wide: [0.11, 0.224], widest: 2560, tone: ['#446a91', '#678cab', '#a3afb4'] },
  'clear-gold': { hash: '04be4e', tall: [0.114, 0.313], wide: [0.094, 0.218], widest: 2560, tone: ['#496b86', '#8297a7', '#a49d9a'] },
  'clear-set': { hash: '1a5454', tall: [0.106, 0.303], wide: [0.091, 0.241], widest: 2560, tone: ['#47618d', '#9195a9', '#98887c'] },
  'clear-dusk': { hash: 'ef1735', tall: [0.147, 0.307], wide: [0.116, 0.243], widest: 2560, tone: ['#736d85', '#a58a8c', '#594f54'] },
  'clear-night': { hash: 'cb0940', tall: [0.012, 0.018], wide: [0.012, 0.026], widest: 2560, tone: ['#0b1d3d', '#112549', '#2d3850'] },
  'few-dawn': { hash: '5cc96f', tall: [0.111, 0.388], wide: [0.125, 0.298], widest: 2560, tone: ['#5d6b86', '#9fa2ab', '#8d867f'] },
  'few-morning': { hash: 'a58b88', tall: [0.11, 0.585], wide: [0.08, 0.432], widest: 2560, tone: ['#687d95', '#a6adb6', '#94999b'] },
  'few-noon': { hash: '466247', tall: [0.11, 0.662], wide: [0.086, 0.576], widest: 3840, tone: ['#607593', '#7487a0', '#8b9497'] },
  'few-afternoon': { hash: 'e91662', tall: [0.079, 0.607], wide: [0.067, 0.458], widest: 3840, tone: ['#9e9da0', '#62758c', '#888c8e'] },
  'few-gold': { hash: '757c05', tall: [0.109, 0.832], wide: [0.093, 0.39], widest: 3840, tone: ['#5e6b7d', '#a0a8ad', '#9c7f6f'] },
  'few-dusk': { hash: '20f307', tall: [0.242, 0.559], wide: [0.137, 0.306], widest: 2560, tone: ['#8391b0', '#868ca3', '#5f5d67'] },
  'few-night': { hash: '5a48bd', tall: [0.013, 0.068], wide: [0.011, 0.058], widest: 3840, tone: ['#1d263e', '#222c45', '#273147'] },
  'broken-dawn': { hash: 'a34ca4', tall: [0.234, 0.699], wide: [0.171, 0.568], widest: 2560, tone: ['#acaebe', '#868999', '#5c616a'] },
  'broken-day': { hash: 'c15769', tall: [0.074, 0.331], wide: [0.094, 0.413], widest: 3840, tone: ['#4f5974', '#9299aa', '#a9c0d3'] },
  'broken-late': { hash: '336ebb', tall: [0.185, 0.771], wide: [0.179, 0.777], widest: 2560, tone: ['#7c8da5', '#97a0ad', '#8e9399'] },
  'broken-gold': { hash: '1187a8', tall: [0.236, 0.738], wide: [0.169, 0.586], widest: 2560, tone: ['#c6bec5', '#8f97a7', '#5b626d'] },
  'broken-dusk': { hash: 'f9bb30', tall: [0.088, 0.186], wide: [0.049, 0.169], widest: 2560, tone: ['#69657a', '#6a5e6c', '#87786b'] },
  'broken-night': { hash: 'cb90da', tall: [0.013, 0.039], wide: [0.01, 0.031], widest: 2560, tone: ['#1e273b', '#20293e', '#273044'] },
  'overcast-day': { hash: 'a72ef3', tall: [0.385, 0.757], wide: [0.331, 0.63], widest: 2560, tone: ['#dadce0', '#b3b4bc', '#929296'] },
  'overcast-low': { hash: '0d0c69', tall: [0.17, 0.323], wide: [0.132, 0.235], widest: 2560, tone: ['#727887', '#828187', '#646465'] },
  'overcast-night': { hash: '097954', tall: [0.018, 0.049], wide: [0.014, 0.033], widest: 2560, tone: ['#303a52', '#20283c', '#171d2e'] },
  'rain-day': { hash: '672c3b', tall: [0.218, 0.558], wide: [0.108, 0.368], widest: 2560, tone: ['#aeb4bf', '#81858f', '#54565b'] },
  'storm-day': { hash: '4d9b1f', tall: [0.095, 0.681], wide: [0.052, 0.411], widest: 3840, tone: ['#bfc3ca', '#54585d', '#494b4f'] },
  'storm-night': { hash: 'c2ab61', tall: [0.019, 0.153], wide: [0.011, 0.082], widest: 3840, tone: ['#505f7f', '#1e2638', '#192030'] },
  'fog-day': { hash: 'ed5346', tall: [0.574, 0.672], wide: [0.466, 0.699], widest: 2560, tone: ['#d0d3d5', '#c6c7c8', '#a1a1a1'] },
  'fog-low': { hash: '923b78', tall: [0.148, 0.41], wide: [0.131, 0.324], widest: 2560, tone: ['#838891', '#a1a1a4', '#8f8f8e'] },
  'fog-night': { hash: '142a8e', tall: [0.031, 0.04], wide: [0.023, 0.043], widest: 2560, tone: ['#2c364d', '#283145', '#1d2335'] },
  'haze-day': { hash: '19b226', tall: [0.184, 0.419], wide: [0.153, 0.313], widest: 2560, tone: ['#808c95', '#9da5a9', '#afa89f'] },
  'haze-low': { hash: '713de9', tall: [0.127, 0.311], wide: [0.107, 0.244], widest: 2560, tone: ['#817973', '#9b8c80', '#87796e'] },
  'snow-day': { hash: '35423e', tall: [0.497, 0.685], wide: [0.48, 0.672], widest: 2560, tone: ['#d0d1d2', '#bebfbf', '#8d8f92'] },
  'snow-low': { hash: 'c10702', tall: [0.141, 0.412], wide: [0.113, 0.274], widest: 2560, tone: ['#868890', '#959598', '#868282'] },
  'snow-night': { hash: 'd57da7', tall: [0.031, 0.049], wide: [0.03, 0.047], widest: 2560, tone: ['#313b52', '#2a3347', '#1b2234'] },
} as const;

export type PlateId = keyof typeof PLATES;
