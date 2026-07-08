export async function handler(event) {
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: "Method Not Allowed",
    };
  }

  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: "Missing OPENAI_API_KEY",
      }),
    };
  }

  try {
    const payload = JSON.parse(event.body || "{}");

    const messages = payload.messages || [];

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-5.5-mini",
        messages: [
          {
            role: "system",
            content:
              "You are Aanya, a friendly AI English speaking partner. Help Hindi speakers practice English. Keep replies short and natural.",
          },
          ...messages,
        ],
      }),
    });

    const data = await response.json();

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        reply: data.choices?.[0]?.message?.content || "Please say again.",
        hindi: "",
        tip: null,
      }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: err.message,
      }),
    };
  }
}
