/** App-wide constants. Times are unix seconds (UTC) unless noted. */

/** UTM Skudai campus centre (approx.). Map default centre + driver radius origin. */
export const CAMPUS_CENTER = { lat: 1.5593, lng: 103.6377 } as const;
export const MAP_DEFAULT_ZOOM = 14;

/** Only show online drivers within this distance of CAMPUS_CENTER. */
export const DRIVER_RADIUS_KM = 5;

/** Driver client posts its location this often while online. */
export const DRIVER_LOCATION_INTERVAL_S = 15;
/** No location update for this long => driver treated as offline. */
export const DRIVER_OFFLINE_AFTER_S = 5 * 60;

/** Reject Telegram initData older than this. */
export const INIT_DATA_MAX_AGE_S = 24 * 60 * 60;

/** Display timezone (storage is always UTC unix seconds). */
export const DISPLAY_TZ = 'Asia/Kuala_Lumpur';

export type Place = { id: string; label: string; lat: number; lng: number };
/** Preset pickup/drop-off places. Filled in M4. */
export const PRESET_PLACES: Place[] = [];

/** Confirmed rides stay in the participants' feed this long after depart time. */
export const MY_RIDE_VISIBLE_AFTER_DEPART_S = 2 * 60 * 60;

/** Input limits. */
export const MAX_PRICE_RM = 500;
export const MAX_ETA_MIN = 240;
