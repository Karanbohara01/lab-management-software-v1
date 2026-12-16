import { beforeEach, describe, expect, it, vi } from 'vitest';
import { httpClient } from '@/api/client';
import { testCatalogApi } from './api';
import type { TestListItem } from './types';

vi.mock('@/api/client', () => ({
  httpClient: {
    get: vi.fn(),
  },
}));

function makeTest(id: number): TestListItem {
  return {
    id,
    code: `T${String(id).padStart(3, '0')}`,
    name: `Test ${id}`,
    type: 'ANALYTE',
    resultMode: 'PARAMETRIC',
    departmentId: 1,
    departmentName: 'Biochemistry',
    category: null,
    specimenType: 'BLOOD_SERUM',
    price: 500,
    turnaroundHours: 4,
    referral: false,
    parameterCount: 1,
    memberCount: 0,
    active: true,
  };
}

describe('testCatalogApi.listAll', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches every page when the catalog exceeds the 100-item page cap', async () => {
    const page0 = Array.from({ length: 100 }, (_, i) => makeTest(i + 1));
    const page1 = Array.from({ length: 25 }, (_, i) => makeTest(i + 101));

    vi.mocked(httpClient.get)
      .mockResolvedValueOnce({
        data: { content: page0, page: 0, size: 100, totalElements: 125, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: { content: page1, page: 1, size: 100, totalElements: 125, totalPages: 2 },
      });

    const all = await testCatalogApi.listAll({ activeOnly: true });

    expect(all).toHaveLength(125);
    expect(all[0]?.code).toBe('T001');
    expect(all[124]?.code).toBe('T125');
    expect(httpClient.get).toHaveBeenCalledTimes(2);
    expect(httpClient.get).toHaveBeenNthCalledWith(1, '/tests', {
      params: { activeOnly: true, page: 0, size: 100 },
    });
    expect(httpClient.get).toHaveBeenNthCalledWith(2, '/tests', {
      params: { activeOnly: true, page: 1, size: 100 },
    });
  });

  it('stops after page 0 when totalPages is 1', async () => {
    vi.mocked(httpClient.get).mockResolvedValueOnce({
      data: { content: [makeTest(1), makeTest(2)], page: 0, size: 100, totalElements: 2, totalPages: 1 },
    });

    const all = await testCatalogApi.listAll({ activeOnly: true });

    expect(all).toHaveLength(2);
    expect(httpClient.get).toHaveBeenCalledTimes(1);
  });
});
