import type { SearchRequest } from '@tunarr/types/schemas';

/** Every music video of one artist, in title order. */
export function artistSearchRequest(artist: string): SearchRequest {
  return {
    filter: {
      type: 'op',
      op: 'and',
      children: [
        {
          type: 'value',
          fieldSpec: {
            key: 'type',
            name: 'Type',
            op: '=',
            type: 'string',
            value: ['music_video'],
          },
        },
        {
          type: 'value',
          fieldSpec: {
            key: 'artistName',
            name: '',
            op: '=',
            type: 'string',
            value: [artist],
          },
        },
      ],
    },
    sort: [{ field: 'sortTitle', direction: 'asc' }],
  };
}
