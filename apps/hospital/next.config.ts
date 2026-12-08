import shared from '../shared/next.config';

export default {
  ...shared,
  env: { NEXT_PUBLIC_APP_PORTAL: 'hospital' },
};
