import { error } from 'console';
import { Context, Schema, h, SessionError, segment } from 'koishi'
import { config } from 'process';

export const name = 'gouqi-siliconflow-image'

//export interface Config { }

export const Config = Schema.object({
  apiKeys: Schema.array(
    Schema.tuple([
      Schema.string().role('secret'),
      Schema.string().default(
        'https://api.siliconflow.cn/v1/images/generations'
      )
    ])),
  size: Schema.tuple([String, String]).default(['1024', '768']).description("width,height"),
  additionalPrompt: Schema.string(),
  negativePrompt: Schema.string().default('nsfw, worst quality, bad quality, low quality, lowres, anatomical nonsense, artistic error, bad anatomy, interlocked fingers, extra fingers, text, artist name, signature, bad feet, extra toes, ugly, poorly drawn, censor, blurry, watermark, simple background, transparent background, old, oldest, glitch, deformed, mutated, disfigured, long body, bad hands, missing fingers, extra digit, fewer digits, cropped, very displeasing, sketch, jpeg artifacts, username, censored, bar_censor, mosaic_censor, conjoined, bad ai-generated, nsfw, long neck, skin blemishes, skin spots, acne, the wrong limb, error, black line, excess hands'),
  allowImage: Schema.boolean().default(true).description('是否允许图生图'),
  numInferenceSteps: Schema.number().default(20).description('num_inference_steps,1 <= x <= 100'),
  guidanceScale: Schema.number().default(1.2).description('guidance_scale,0 <= x <= 20'),
  batchSize: Schema.number().default(1).description('batch_size, 1 <= x <= 4'),
  //strength: Schema.number().default(0.85).description('strength, 0 <= x <= 1'),
  timeout: Schema.number().default(20000).description('timeout，毫秒')
});
var CTX = null;
async function fetchImage(url: string): Promise<string> {
  const imageBuffer = await CTX.http.get(
    url, {
    headers: {},
    responseType: 'arraybuffer'
  });

  return `data:image/png;base64,${Buffer.from(imageBuffer).toString('base64')}`;
}
async function generateImage(token, apiUrl, prompt, negative_prompt = "", image_width = 512, image_height = 512, batch_size = 1, seed = Math.floor(Math.random() * 10000000000), num_inference_steps = 20, guidance_scale = 7.5, timeout = 3500, image_url = null, base64url = null) {

  const headers = {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
    "user-agent": "node-fetch"
  };

  let jsonBody = {
    "model": "Kwai-Kolors/Kolors",
    "prompt": prompt,
    "negative_prompt": negative_prompt,
    "image_size": `${image_width}x${image_height}`,
    "batch_size": batch_size,
    "seed": seed,
    "num_inference_steps": num_inference_steps,
    "guidance_scale": guidance_scale,
    //"image_url": image_url,
  };
  if (image_url) {
    jsonBody["image"] = image_url;
  }
  // if (strength !== null) {
  //   jsonBody['strength'] = strength;
  // }
  const body = JSON.stringify(jsonBody);
  console.log(body);
  try {
    //fetch:
    // const response = await fetch(apiUrl, {
    //   method: 'POST',
    //   headers: headers,
    //   body: body,
    // });

    // if (!response.ok) {
    //   const errorBody = await response.text();
    //   console.error(`HTTP error! status: ${response.status}, body: ${errorBody}`);
    //   return null; // 或者抛出错误
    // }

    // const data = await response.json();

    // axios
    const response = await CTX.http.post(apiUrl, body, {
      headers: headers,
      timeout: timeout
    });
    return response;
    //const data = response.data;
    //console.log(response);
    // {
    //   images: [
    //     {
    //       url: 'https://sc-maas.oss-cn-shanghai.aliyuncs.com/outputs%2F20250416%2Frsssnxhh0w.jpeg?Expires=1744741265&OSSAccessKeyId=LTAI5tQnPSzwAnR8NmMzoQq4&Signature=DaInMmOoNQ%2BO0uINQ5KmivAj3wA%3D'
    //     }
    //   ],
    //   timings: { inference: 0.165 },
    //   seed: 4907383502,
    //   shared_id: '0',
    //   data: [
    //     {
    //       url: 'https://sc-maas.oss-cn-shanghai.aliyuncs.com/outputs%2F20250416%2Frsssnxhh0w.jpeg?Expires=1744741265&OSSAccessKeyId=LTAI5tQnPSzwAnR8NmMzoQq4&Signature=DaInMmOoNQ%2BO0uINQ5KmivAj3wA%3D'
    //     }
    //   ],
    //   created: 1744737665
    // }

    //console.log(data);
    // [
    //   {
    //     url: 'https://sc-maas.oss-cn-shanghai.aliyuncs.com/outputs%2F20250416%2Frsssnxhh0w.jpeg?Expires=1744741265&OSSAccessKeyId=LTAI5tQnPSzwAnR8NmMzoQq4&Signature=DaInMmOoNQ%2BO0uINQ5KmivAj3wA%3D'
    //   }
    // ]

  } catch (error) {
    console.error('There was a problem with the fetch operation:', error);
    throw error;
    return null;
  }
}

export function apply(ctx: Context, config) {
  // write your plugin here
  CTX = ctx;
  ctx.command("kolors <prompts:text>")
    .alias("可图")
    .action(async ({ session, options: options2 }, input) => {
      try {
        if (!config.apiKeys.length) {
          throw new Error("没有配置key");
        }
        if (!config.allowImage && h.select(input, 'img').length) {
          throw new Error("不允许输入图片");
        }
        const apiKey = config.apiKeys[Math.floor(Math.random() * config.apiKeys.length)];
        //ctx.logger.info(apiKey[0]);
        let textList = h.select(input, 'text').map((item) => h.text(item.attrs.content));
        let imagePrompt = '';
        textList.map(item => { imagePrompt += item.attrs.content });
        if (config.additionalPrompt) {
          imagePrompt += ',' + config.additionalPrompt;
        }
        let imgList = h.select(input, 'img').map((item) => h.image(item.attrs.src));
        if (imgList.length > 1) {
          throw new Error("图片数量过多");
        }
        let base64Url = null;
        let imgUrl = null;
        if (imgList.length) {
          imgUrl = imgList[0].attrs.src;
          imgUrl = imgUrl.replace('https://', 'http://');
          //base64Url = await fetchImage(imgUrl);
        }

        //seed: 0 <= x <= 9999999999
        const result = await generateImage(apiKey[0],
          apiKey[1],
          imagePrompt, config.negativePrompt,
          config.size[0], config.size[1],
          config.batchSize, Math.floor(Math.random() * 10000000000),
          config.numInferenceSteps, config.guidanceScale, config.timeout, imgUrl, base64Url);
        let childrenMsg = [];
        if (result && result.images && result.images.length > 0) {
          for (let i = 0; i < result.images.length; ++i) {
            ctx.logger.info('image_url:', result.images[i].url);
            const imageData = await fetchImage(result.images[i].url);
            childrenMsg.push(h.image(imageData));
          }
          //ctx.logger.info("Timings:", (result.timings?.inference || 0) + "\n");
          ctx.logger.info("Seed:", result.seed);

          //childrenMsg.push("Timings:" + result.timings?.inference || 0);
          childrenMsg.push("Seed:" + result.seed);
        } else {
          ctx.logger.info("Failed to generate image.");
        }
        const msg = h(
          "message",
          { forward: true },
          childrenMsg
        );
        await session.send(msg);
      } catch (error) {
        ctx.logger.info(error);
        await session.send(error.message);
      }

    }
    );
}
