import type { CommuteOption, Place, WeatherState } from '@/types/commute';

/**
 * Generates an authentic Beckn Protocol v1.2 / ONDC Mobility (TRV10/TRV11)
 * on_search response payload representing the active route query.
 */
export function buildBecknPayload(
  origin: Place,
  destination: Place,
  options: CommuteOption[],
  weather: WeatherState
) {
  const txnId = `txn-blr-${origin.id.replace(/\W/g, '').slice(0, 6)}-${destination.id.replace(/\W/g, '').slice(0, 6)}`;
  const timestamp = new Date().toISOString();

  const nyOption = options.find((o) => o.primaryProvider === 'namma-yatri');
  const bestHybrid = options.find((o) => o.kind === 'hybrid');
  const metroLeg = bestHybrid?.legs.find((l) => l.mode === 'metro');

  const searchRequest = {
    context: {
      domain: 'ONDC:TRV10',
      country: 'IND',
      city: 'std:080',
      action: 'search',
      core_version: '2.0.0',
      bap_id: 'nammasplit-capstone.blr.in',
      bap_uri: 'https://api.nammasplit.blr.in/beckn',
      transaction_id: txnId,
      message_id: `msg-${Date.now().toString(36)}`,
      timestamp,
      ttl: 'PT30S',
    },
    message: {
      intent: {
        fulfillment: {
          stops: [
            {
              type: 'START',
              location: {
                gps: `${origin.lat.toFixed(6)},${origin.lng.toFixed(6)}`,
                descriptor: { name: origin.name },
              },
            },
            {
              type: 'END',
              location: {
                gps: `${destination.lat.toFixed(6)},${destination.lng.toFixed(6)}`,
                descriptor: { name: destination.name },
              },
            },
          ],
        },
        tags: [
          {
            descriptor: { code: 'ENVIRONMENTAL_CONTEXT' },
            list: [
              { descriptor: { code: 'RAIN_MM_HR' }, value: String(weather.rainMmPerHr) },
              { descriptor: { code: 'TEMP_C' }, value: String(weather.temperatureC) },
              { descriptor: { code: 'WEATHER_SOURCE' }, value: weather.source },
            ],
          },
        ],
      },
    },
  };

  const onSearchResponse = {
    context: {
      ...searchRequest.context,
      action: 'on_search',
      bpp_id: 'api.beckn.juspay.in/dev/bap/namma-yatri',
      bpp_uri: 'https://api.beckn.juspay.in/namma-yatri/bpp',
    },
    message: {
      catalog: {
        descriptor: { name: 'Namma Yatri + BMRCL Open Mobility Sandbox' },
        providers: [
          {
            id: 'namma-yatri-blr',
            descriptor: { name: 'Namma Yatri (Zero-Commission Auto)' },
            items: nyOption
              ? [
                  {
                    id: 'ITEM_AUTO_METERED',
                    descriptor: { name: nyOption.title, code: 'AUTO_RICKSHAW' },
                    price: {
                      currency: 'INR',
                      value: nyOption.totalCostINR.toFixed(2),
                    },
                    time: {
                      duration: `PT${Math.round(nyOption.totalDurationMin)}M`,
                    },
                    tags: [
                      {
                        descriptor: { code: 'SURGE_METRICS' },
                        list: [
                          { descriptor: { code: 'MULTIPLIER' }, value: nyOption.avgSurgeMultiplier.toFixed(2) },
                          { descriptor: { code: 'CO2_GRAMS' }, value: String(Math.round(nyOption.totalCo2Grams)) },
                        ],
                      },
                    ],
                  },
                ]
              : [],
          },
          ...(metroLeg
            ? [
                {
                  id: 'bmrcl-ondc-trv11',
                  descriptor: { name: 'BMRCL Namma Metro (ONDC:TRV11)' },
                  items: [
                    {
                      id: `METRO_${metroLeg.metroLine?.toUpperCase() ?? 'MIX'}`,
                      descriptor: {
                        name: `${metroLeg.fromName} → ${metroLeg.toName}`,
                        code: 'SJT',
                      },
                      price: {
                        currency: 'INR',
                        value: metroLeg.costINR.toFixed(2),
                      },
                      time: {
                        duration: `PT${Math.round(metroLeg.durationMin)}M`,
                      },
                    },
                  ],
                },
              ]
            : []),
        ],
      },
    },
  };

  return { searchRequest, onSearchResponse };
}
