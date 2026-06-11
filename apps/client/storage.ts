const getKey = (deviceId: string, key: string) => `${deviceId}_${key}`;

export const storage = {
  get: (deviceId: string, key: string) => {
    const val = localStorage.getItem(getKey(deviceId, key));
    return val ? JSON.parse(val) : null;
  },
  set: (deviceId: string, key: string, value: any) => {
    localStorage.setItem(getKey(deviceId, key), JSON.stringify(value));
  },
};
