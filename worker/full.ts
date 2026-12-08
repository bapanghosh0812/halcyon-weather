import { CITIES, type City } from '../shared/cities.ts';
import { setRainLabels } from '../server/rain.ts';
import { cityName } from '../server/weatherPages/catalog.ts';
import { handleWeatherPage } from '../server/weatherPages/handler.ts';
import { createWorker } from './app.ts';
import { openSocket } from './socket.ts';

// The rain map is labelled with the catalogue's towns, in the reader's language.
setRainLabels({ places: CITIES, nameOf: (place, lang) => ('id' in place ? cityName(place as City, lang) : place.name) });

/** The full build: everything, including the weather pages (needs the Workers Paid plan). */
export default createWorker(handleWeatherPage, openSocket);
