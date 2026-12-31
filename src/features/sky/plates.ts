// Written by scripts/build-sky.py. Do not edit by hand.

/**
 * Each photograph of the sky: the darkest light behind the words of Today (0 to 1), the brightest behind the number and
 * behind the sentence below it, on phones and on computers; its largest wide size, and its colours at the top, in the middle and at the horizon.
 */
export const PLATES = {
  'clear-dawn': { hash: '79ac7f', tall: [0.128, 0.358, 0.793], wide: [0.085, 0.141, 0.208], widest: 3840, tone: ['#677191', '#dac4bc', '#736c73'] },
  'clear-rise': { hash: 'c6487d', tall: [0.126, 0.315, 0.672], wide: [0.114, 0.167, 0.234], widest: 3840, tone: ['#65718a', '#d0b4a0', '#ae8686'] },
  'clear-morning': { hash: '510fc1', tall: [0.053, 0.126, 0.269], wide: [0.07, 0.127, 0.169], widest: 3840, tone: ['#384d6c', '#6683a9', '#c1cac4'] },
  'clear-noon': { hash: 'd5f044', tall: [0.051, 0.114, 0.224], wide: [0.057, 0.092, 0.119], widest: 3840, tone: ['#3b5172', '#57769e', '#b7c6c7'] },
  'clear-afternoon': { hash: '2fe5a2', tall: [0.071, 0.138, 0.273], wide: [0.089, 0.122, 0.155], widest: 3840, tone: ['#3d5879', '#6183a9', '#b8cad3'] },
  'clear-gold': { hash: 'b9dfd0', tall: [0.048, 0.116, 0.291], wide: [0.063, 0.099, 0.14], widest: 3840, tone: ['#35485c', '#7b8f9f', '#b3a9a5'] },
  'clear-set': { hash: '17fc00', tall: [0.029, 0.084, 0.39], wide: [0.06, 0.098, 0.156], widest: 3840, tone: ['#283452', '#a6a3a8', '#ac978f'] },
  'clear-dusk': { hash: '05c756', tall: [0.202, 0.471, 0.635], wide: [0.099, 0.193, 0.279], widest: 3840, tone: ['#9185a5', '#ce918f', '#5c5456'] },
  'clear-night': { hash: '539c02', tall: [0.011, 0.014, 0.019], wide: [0.012, 0.015, 0.02], widest: 3840, tone: ['#0f1c38', '#152545', '#2d3850'] },
  'few-dawn': { hash: '91744c', tall: [0.066, 0.219, 0.537], wide: [0.121, 0.254, 0.307], widest: 3840, tone: ['#475268', '#9a9da4', '#958b84'] },
  'few-morning': { hash: 'f4054a', tall: [0.086, 0.209, 0.883], wide: [0.081, 0.163, 0.383], widest: 3840, tone: ['#67788d', '#b4bbc4', '#93989a'] },
  'few-noon': { hash: '466247', tall: [0.107, 0.521, 0.812], wide: [0.082, 0.621, 0.616], widest: 3840, tone: ['#607593', '#7487a0', '#8b9497'] },
  'few-afternoon': { hash: 'e91662', tall: [0.075, 0.583, 0.421], wide: [0.063, 0.429, 0.348], widest: 3840, tone: ['#9e9da0', '#62758c', '#888c8e'] },
  'few-gold': { hash: '757c05', tall: [0.103, 0.651, 0.892], wide: [0.091, 0.322, 0.278], widest: 3840, tone: ['#5e6b7d', '#a0a8ad', '#9c7f6f'] },
  'few-dusk': { hash: '455c4a', tall: [0.112, 0.778, 0.837], wide: [0.148, 0.263, 0.347], widest: 3840, tone: ['#b5c2e5', '#525d78', '#636169'] },
  'few-night': { hash: '5a48bd', tall: [0.013, 0.052, 0.092], wide: [0.011, 0.062, 0.061], widest: 3840, tone: ['#1d263e', '#222c45', '#273147'] },
  'broken-dawn': { hash: 'fefb2a', tall: [0.226, 0.823, 0.712], wide: [0.227, 0.786, 0.693], widest: 3840, tone: ['#b6b7c8', '#898b99', '#60636b'] },
  'broken-day': { hash: 'c15769', tall: [0.077, 0.158, 0.356], wide: [0.089, 0.329, 0.402], widest: 3840, tone: ['#4f5974', '#9299aa', '#a9c0d3'] },
  'broken-late': { hash: 'e3f952', tall: [0.199, 0.779, 0.908], wide: [0.198, 0.838, 0.953], widest: 3840, tone: ['#808fa4', '#9ba2ae', '#8d9297'] },
  'broken-gold': { hash: 'aa23b6', tall: [0.24, 0.851, 0.725], wide: [0.18, 0.613, 0.6], widest: 3840, tone: ['#cdc5ce', '#9298a7', '#60646d'] },
  'broken-dusk': { hash: '130e74', tall: [0.039, 0.095, 0.106], wide: [0.082, 0.158, 0.163], widest: 3840, tone: ['#474456', '#57484e', '#ceb3aa'] },
  'broken-night': { hash: 'b6fd56', tall: [0.013, 0.031, 0.034], wide: [0.01, 0.025, 0.027], widest: 3840, tone: ['#1d263a', '#202a3e', '#293247'] },
  'overcast-day': { hash: '0cd84c', tall: [0.424, 0.753, 0.54], wide: [0.359, 0.612, 0.555], widest: 3840, tone: ['#d8dae3', '#b1b4be', '#939498'] },
  'overcast-low': { hash: '6237e3', tall: [0.161, 0.329, 0.541], wide: [0.141, 0.224, 0.236], widest: 3840, tone: ['#777e8e', '#868387', '#6f6968'] },
  'overcast-night': { hash: '3759be', tall: [0.02, 0.047, 0.026], wide: [0.016, 0.032, 0.027], widest: 3840, tone: ['#2f3952', '#20283c', '#181e2f'] },
  'rain-day': { hash: 'f7c784', tall: [0.211, 0.52, 0.365], wide: [0.155, 0.369, 0.274], widest: 3840, tone: ['#acb3c2', '#7e838f', '#57595e'] },
  'storm-day': { hash: '2c40a8', tall: [0.076, 0.612, 0.357], wide: [0.077, 0.432, 0.323], widest: 3840, tone: ['#b1b4bc', '#4c5055', '#484a4d'] },
  'storm-night': { hash: '643749', tall: [0.015, 0.13, 0.071], wide: [0.015, 0.087, 0.063], widest: 3840, tone: ['#495674', '#1b2234', '#191f2f'] },
  'fog-day': { hash: 'd72b1b', tall: [0.578, 0.675, 0.651], wide: [0.513, 0.702, 0.657], widest: 3840, tone: ['#ced4dd', '#c7c8ca', '#a1a0a0'] },
  'fog-low': { hash: '6564a4', tall: [0.203, 0.535, 0.799], wide: [0.195, 0.393, 0.507], widest: 3840, tone: ['#a4a9b3', '#cfd0d3', '#b7b5b5'] },
  'fog-night': { hash: 'e7bf1f', tall: [0.031, 0.042, 0.039], wide: [0.026, 0.044, 0.039], widest: 3840, tone: ['#2d374f', '#293146', '#1d2335'] },
  'haze-day': { hash: '8d6f56', tall: [0.19, 0.406, 0.66], wide: [0.185, 0.311, 0.378], widest: 3840, tone: ['#88949f', '#b4bec5', '#d1c9bf'] },
  'haze-low': { hash: '5e7b2f', tall: [0.137, 0.361, 0.611], wide: [0.12, 0.252, 0.315], widest: 3840, tone: ['#958c85', '#beaea1', '#9e8e81'] },
  'snow-day': { hash: '7c7eda', tall: [0.498, 0.704, 0.651], wide: [0.498, 0.665, 0.661], widest: 3840, tone: ['#d1d0d2', '#bfbfc1', '#8f9193'] },
  'snow-low': { hash: '90073d', tall: [0.15, 0.31, 0.477], wide: [0.121, 0.222, 0.261], widest: 3840, tone: ['#878990', '#98979a', '#868283'] },
  'snow-night': { hash: '901278', tall: [0.031, 0.052, 0.045], wide: [0.031, 0.047, 0.047], widest: 3840, tone: ['#313b52', '#2a3347', '#1b2235'] },
} as const;

export type PlateId = keyof typeof PLATES;
