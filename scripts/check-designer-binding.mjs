// Deployment metadata only: never retrieve or print secret values.
// Provider keys are set in Super Admin and read for each request, so the deployed
// Designer service must not keep the old OPENAI_API_KEY secret binding.
import {createRequire} from 'node:module';
const require=createRequire(new URL('../functions/package.json',import.meta.url));
const {GoogleAuth}=require('google-auth-library');
const auth=new GoogleAuth({scopes:['https://www.googleapis.com/auth/cloud-platform']});
const client=await auth.getClient();
const {data}=await client.request({url:'https://cloudfunctions.googleapis.com/v2/projects/lesson-lit/locations/us-central1/functions/designerImage'});
if(data.state&&data.state!=='ACTIVE')throw Error(`Designer is not active after deployment (${data.state}).`);
const legacy=(data.serviceConfig?.secretEnvironmentVariables??[]).filter(v=>v.key==='OPENAI_API_KEY');
if(legacy.length)throw Error('Designer still binds the old image API secret. Provider keys now come from Super Admin.');
console.log('Designer is active with no legacy provider key binding. No secret value was retrieved.');
