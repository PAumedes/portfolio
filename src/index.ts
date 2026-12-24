import { env } from 'cloudflare:workers';
import { databaseAnswers } from './data/health';
import { createSite } from './web/site';

export default createSite({ databaseAnswers: () => databaseAnswers(env.DB) });
