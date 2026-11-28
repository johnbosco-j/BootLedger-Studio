import {analyze} from './analyze.mjs';
self.onmessage=async({data})=>{
  try{self.postMessage(await analyze(data.mode,data.inputs))}
  catch(error){self.postMessage({error:error.message})}
}
