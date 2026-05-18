namespace AiShortsGenerator.Services;

using System;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using Models;

public class GeminiApiService(HttpClient httpClient, IConfiguration configuration)
{
    public async Task<List<VideoContentItem>> CallGoogleApi(string input)
    {
        if (string.IsNullOrWhiteSpace(input))
        {
            throw new ArgumentException("User input cannot be null or empty", nameof(input));
        }

        var apiKey = configuration["GoogleApi:GeminiKey"];

        if (string.IsNullOrEmpty(apiKey))
        {
            throw new InvalidOperationException("API key is not configured");
        }

        string url = $"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key={apiKey}";

        var requestPayload = new
        {
            contents = new[]
            {
                new
                {
                    role = "user",
                    parts = new[]
                    {
                        new { text = input }
                    }
                }
            },
            generationConfig = new
            {
                temperature = 1,
                topK = 40,
                topP = 0.95,
                maxOutputTokens = 8192
            }
        };

        string requestBody = JsonSerializer.Serialize(requestPayload);

        var content = new StringContent(requestBody, Encoding.UTF8, "application/json");

        Console.WriteLine($"Sending request to Gemini API: {requestBody}");

        var response = await httpClient.PostAsync(url, content);

        var responseString = await response.Content.ReadAsStringAsync();
        Console.WriteLine($"Received response from Gemini API (Status: {response.StatusCode}): {responseString}");

        if (response.IsSuccessStatusCode)
        {
            if (!string.IsNullOrEmpty(responseString))
            {
                var dataJson = JsonSerializer.Deserialize<JsonElement>(responseString);

                if (dataJson.TryGetProperty("candidates", out var candidates))
                {
                    var contentText = candidates[0]
                        .GetProperty("content")
                        .GetProperty("parts")[0]
                        .GetProperty("text")
                        .GetString();

                    if (!string.IsNullOrEmpty(contentText))
                    {
                        // Remove the markdown code block wrapper if present
                        if (contentText.StartsWith("```json\n") && contentText.EndsWith("\n```"))
                        {
                            contentText = contentText.Substring("```json\n".Length, contentText.Length - "```json\n".Length - "\n```".Length);
                        }

                        Console.WriteLine($"Attempting to deserialize contentText: {contentText}");

                        // Attempt to deserialize the contentText to ensure it's valid JSON
                        var videoContentList = JsonSerializer.Deserialize<List<VideoContentItem>>(contentText);

                        if (videoContentList != null)
                        {
                            return videoContentList;
                        }
                    }
                }
            }
        }

        throw new Exception($"Error calling Google API: {response.StatusCode}, Content: {responseString}");
    }
}